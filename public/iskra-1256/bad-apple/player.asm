; © LLM, Danila Sukharev, 2026. Modern program. https://github.com/ddanila/iskra-1256
; Silent film player for an experimental Iskra-1256
; =================================================
;
; This ROM replaces the П7 language. It loads a whole film from cassette into
; RAM, then draws it on the БОСГИ screen in step with the instruction clock.
; Every picture cell is one character, either a space or the letter Ж.
;
;   $0000  Start    test the memory, load the tape, run the main loop
;   $0100  Devices  film bytes, screen, keyboard
;   $0200  Frame    walk down the rows and find those that change
;   $0300  Output   send one row to the screen
;   $0400  Rows     choose a decoder, flip cells, unpack bits
;   $0500  Pace     wait for the next frame
;   $0600  Halt     stop after a fault
;   $0700  Edges    read the columns where a row changes shade
;   $0800  Stripes  paint a row from those columns
;   $0900  Copies   take a row from its neighbour, or slide it sideways
;
; A conditional branch cannot leave its 256-byte page, so each page holds
; routines that work together. CALL reaches any of them.
;
; Film format, after an eight-byte header:
;
;   frame   wait_blocks, wait_loops, mode, then for CHANGED two mask bytes
;           (one bit per row, top row first) and one code per marked row
;   end     $FF in place of wait_blocks. The film starts again.
;
; The encoder is tools/icv4.py in https://github.com/ddanila/iskra-1256.
; Assemble this file there with tools/assembler.py, which expands the macros.

; Film settings. tools/icv4_rom.py fills these in for each cassette.
.equ WIDTH, 64              ; cells in a row: 32, 48 or 64
.equ HEIGHT, 16             ; rows: 8, 10 or 16
.equ FILM_PAGE, 16          ; first 256-byte RAM page of the film
.equ FILM_END, 255          ; page after the last one
.equ FILM_SUM, 0            ; low byte of the sum of all film bytes
.equ ROM_PAGES, 0           ; opening pages kept in ROM instead of on tape

; Devices and their commands
.equ KEYBOARD, 1
.equ SCREEN, 5
.equ CASSETTE, 8
.equ KEY_WAITING, 6         ; keyboard status when it is selected
.equ ALLOW_REQUEST, 2       ; keyboard: signal the next key
.equ FETCH, 4               ; keyboard: hand over the key. Cassette: status
.equ WRITE, 9               ; screen: accept one character
.equ TAPE_CONTROL, 11       ; cassette: obey the drive code in the output latch
.equ READ_ZONE, 12          ; cassette: start the next 256-byte zone
.equ READ_NEXT, 13          ; cassette: next byte. Keyboard: accept a key
.equ BUSY, 1
.equ READY, 2

; Characters and screen controls
.equ DARK, ' '
.equ LIT, $76               ; Ж, the densest-looking letter
.equ SWAP_SHADE, DARK ^ LIT ; XOR turns either shade into the other
.equ HOME, 1
.equ CLEAR, 3
.equ LINE_FEED, 10
.equ RETURN, 13
.equ WIDE_ROWS, 15          ; 64 characters in a row
.equ NARROW_ROWS, 14        ; 32 characters in a row

; Keys, as the browser player sends them
.equ KEY_RESTART, 0
.equ KEY_STOP, 78
.equ KEY_PAUSE, 81

; Frame modes. Mode 0 repeats the picture.
.equ INVERTED, 1
.equ CHANGED, 2

; RAM. The registers and the edge list are on page 0.
.equ EDGES, $40             ; columns where the current row changes shade
.equ PICTURE_PAGE, 1        ; pages 1 to 4 hold the picture
.equ ROW_STRIDE, 64         ; bytes between rows, whatever the width
.equ HEADER_BYTES, 8

; Registers with one meaning throughout. Others are named where they are used.
.reg paused, A4
.reg film_low, A1           ; next film byte
.reg film_at_page, B1
.reg picture_at, B2         ; RAM page of the current row
.reg row_start, A3          ; its first cell within that page
.reg cell, A2               ; the cell being read or written
.reg rows_left, B3
.reg cells_left, B4
.reg frame_mode, B0
.reg row_mask, A5           ; rows still to come, next one in the top bit
.reg lower_mask, A6         ; the same for rows 9 to 16
.reg code, BA               ; how the current row is stored
.reg shade, B6
.reg wait_blocks, BE        ; pause after the frame, set by the encoder
.reg wait_loops, BC

; Common steps
; ------------
; ST and branches clear the accumulator, so ADD after either acts as a load.
; Each macro below starts and ends with the accumulator empty.

.macro set target, value
    ADDI value
    ST target
.endmacro

.macro copy target, source
    ADD source
    ST target
.endmacro

.macro increase counter
    ADD counter
    ADDK.ST 1
.endmacro

.macro decrease counter
    ADD counter
    SUBK.ST 1
.endmacro

; Shift left. W2 receives the bit that falls out, ready for BW2.
.macro double value
    ADD value
    ADD value
    ST value
.endmacro

.macro if_equal value, wanted, target
    ADD value
    XORI wanted
    BW1 target
.endmacro

.macro if_not_equal value, wanted, target
    ADD value
    XORI wanted
    BNW1 target
.endmacro

; Adding 256 - limit carries out of the byte exactly when value >= limit.
.macro if_at_least value, limit, target
    ADD value
    ADDI 256 - (limit)
    BW2 target
.endmacro

.macro repeat_until_zero counter, target
    decrease counter
    if_not_equal counter, 0, target
.endmacro

.macro use_page page_register
    ADD page_register
    PAGE
.endmacro

; Address a device. The latch carries its number and command 0 selects it.
.macro select device
    ADDI device
    XCHG
    ANDI 0
    IO
.endmacro

.macro command number
    ADDI number
    IO
    ANDI 0
.endmacro

.macro show_character character
    ADDI character
    CALL put
.endmacro


; $0000 · Start
; =============
.org $0000

; Memory test: write to the last page that the film needs and read it back.
; Without the expansion this fails before the tape moves.
start:
.scope
.reg load_low, A0
.reg load_page, B7
.reg checksum, B9
.equ PATTERN, $A5
    ST checksum
    ST load_low
    ADDI FILM_END - 1
    PAGE
    set [load_low], PATTERN
    if_not_equal [load_low], PATTERN, fault
    PAGE

; Load the film one zone at a time and add up its bytes.
    ST checksum
    set load_page, FILM_PAGE
    CALL select_cassette
    ADDI 12
    XCHG
    command TAPE_CONTROL
.zone:
    CALL select_cassette
    ADDI READ_ZONE
    CALL tape_reply
    ANDI 0
    ST load_low
    use_page load_page
.byte_of_zone:
    ADDI READ_NEXT
    CALL tape_reply
    ST [load_low]
    ADD [load_low]
    ADD checksum
    ST checksum
    increase load_low
    if_not_equal load_low, 0, .byte_of_zone
    PAGE
    increase load_page
    if_not_equal load_page, lo(FILM_END), .zone
    if_not_equal checksum, FILM_SUM, fault
.endscope

    CALL select_screen
.if WIDTH == 32
    show_character NARROW_ROWS
.else
    show_character WIDE_ROWS
.endif
    CALL accept_key
    ST paused

; Main loop: one turn for each frame. While paused it only reads the keyboard.
play:
    CALL rewind
next_frame:
    CALL check_keys
    if_not_equal paused, 0, next_frame
    CALL film_byte
    ST wait_blocks
    if_equal wait_blocks, $FF, play
    CALL film_byte
    ST wait_loops
    CALL select_screen
    CALL show_frame
    CALL pace
    JMP next_frame

; Report E on the screen and stop. Reached for missing memory, a tape error
; or a wrong checksum.
fault:
    CALL select_screen
    show_character 'E'
    CALL halt

select_cassette:
    select CASSETTE
    ANDI 0
    RET

; Send the command in ACC and return the byte the cassette answers with.
tape_reply:
.scope
.reg status, B8
    IO
.check:
    ST status
    if_equal status, READY, .ready
    if_not_equal status, BUSY, fault
    ADDI FETCH
    IO
    JMP .check
.ready:
    XCHG
    RET
.endscope


; $0100 · Devices
; ===============
.org $0100

; Return the next film byte in ACC. Leaves RAM on the picture page.
film_byte:
.scope
.reg result, BD
.if ROM_PAGES > 0
    if_at_least film_at_page, FILM_PAGE, .from_ram
    CALL rom_film_byte
    ST result
    JMP .advance
.from_ram:
.endif
    use_page film_at_page
    copy result, [film_low]
.advance:
    increase film_low
    if_not_equal film_low, 0, .same_page
    increase film_at_page
.same_page:
    use_page picture_at
    ADD result
    RET
.endscope

rewind:
    set film_low, HEADER_BYTES
    set film_at_page, FILM_PAGE - ROM_PAGES
    RET

select_screen:
    select SCREEN
    ANDI 0
    RET

; Send the character in ACC to the screen.
put:
    XCHG
    command WRITE
    RET

; Let the keyboard accept one key.
accept_key:
    select KEYBOARD
    ANDI 0
    command READ_NEXT
    command ALLOW_REQUEST
    RET

; Act on a waiting key, if any. Keys take effect between frames.
check_keys:
.scope
.reg key, BF
    select KEYBOARD
    XORI KEY_WAITING
    BNW1 .done
    command FETCH
    XCHG
    ST key
    CALL accept_key
    if_equal key, KEY_PAUSE, .pause
    if_equal key, KEY_STOP, .stop
    if_not_equal key, KEY_RESTART, .done
    ST paused
    CALL rewind
    RET
.stop:
    set paused, 1
    CALL select_screen
    show_character CLEAR
    CALL rewind
    RET
.pause:
    ADD paused
    XORI 1
    ST paused
.done:
    RET
.endscope


; $0200 · Frame
; =============
.org $0200

; Read one frame and bring both the picture in RAM and the screen up to date.
show_frame:
    CALL film_byte
    ST frame_mode
    if_not_equal frame_mode, CHANGED, .top
    CALL film_byte
    ST row_mask
    CALL film_byte
    ST lower_mask
.top:
    show_character HOME
    ST row_start
    set picture_at, PICTURE_PAGE
    set rows_left, HEIGHT
.row:
    copy cell, row_start
    set cells_left, WIDTH
    CALL show_row
    decrease rows_left
    if_equal rows_left, 0, .done
    show_character RETURN
    show_character LINE_FEED
    ADD row_start
    ADDI ROW_STRIDE
    ST row_start
    BW2 .next_page          ; four rows fill a page
    JMP .row
.next_page:
    increase picture_at
    JMP .row
.done:
    RET

show_row:
    if_equal frame_mode, CHANGED, .changed
    if_equal frame_mode, INVERTED, .invert
    RET

; The next bit of the mask tells whether this row has a code on the tape.
.changed:
.if HEIGHT > 8
    if_not_equal rows_left, HEIGHT - 8, .next_bit
    copy row_mask, lower_mask
.next_bit:
.endif
    double row_mask
    BW2 .decode
    RET
.decode:
    CALL decode_row
    CALL draw_row
    RET

.invert:
    use_page picture_at
.invert_cell:
    ADD [cell]
    XORI SWAP_SHADE
    ST [cell]
    increase cell
    repeat_until_zero cells_left, .invert_cell
    CALL draw_row
    RET


; $0300 · Output
; ==============
; The test bench times drawing from the first instruction here to $0380.
.org $0300

; Send the current row from RAM to the screen.
draw_row:
    copy cell, row_start
    set cells_left, WIDTH
.send:
    ADD [cell]
    CALL put
    increase cell
    repeat_until_zero cells_left, .send
    JMP row_drawn

.org $0380
row_drawn:
    RET


; $0400 · Rows
; ============
; A code is one byte, followed by its operands.
;
;   0–169     up to four edges, see page $0700
;   170–177   five to eight edges
;   178       the row itself, one bit per cell
;   179       same as the row above
;   180–186   flip two to eight listed cells
;   187       flip a run: first cell, length
;   188, 189  slide left or right by one cell, wrapping around
;   190       same as the row below in the previous picture
;   192–255   flip one cell, whose column is code - 192
.equ BITS, 178
.equ AS_ABOVE, 179
.equ FLIP_LIST, 180
.equ FLIP_RUN, 187
.equ SLIDE_LEFT, 188
.equ SLIDE_RIGHT, 189
.equ FLIP_ONE, 192
.org $0400

; Update the current row in RAM. The most common kinds are tested first.
decode_row:
.scope
.reg count, B5
    CALL film_byte
    ST code
    if_at_least code, FLIP_ONE, .flip_one
    if_at_least code, SLIDE_LEFT, .copy
    if_equal code, FLIP_RUN, .flip_run
    if_at_least code, FLIP_LIST, .flip_list
    if_equal code, AS_ABOVE, .copy
    if_equal code, BITS, .bits
    CALL read_edges
    CALL paint_stripes
    RET
.bits:
    CALL unpack_bits
    RET
.copy:
    CALL copy_row
    RET

.flip_one:
    ADD code
    ANDI $3F
    CALL flip_column
    RET

.flip_list:
    ADD code
    ADDI 256 - (FLIP_LIST - 2)
    ST count
.flip_next:
    CALL film_byte
    CALL flip_column
    repeat_until_zero count, .flip_next
    RET

.flip_run:
    CALL film_byte
    ADD row_start
    ST cell
    CALL film_byte
    ST count
.flip_along:
    CALL flip
    increase cell
    repeat_until_zero count, .flip_along
    RET
.endscope

; Flip the cell in the column given by ACC.
flip_column:
    ADD row_start
    ST cell
flip:
    ADD [cell]
    XORI SWAP_SHADE
    ST [cell]
    RET

; Turn each bit into a cell, high bit first. A set bit is lit.
unpack_bits:
.scope
.reg bytes_left, B5
.reg bits, B7
.reg bits_left, BB
    set bytes_left, WIDTH / 8
.next_byte:
    CALL film_byte
    ST bits
    set bits_left, 8
.next_bit:
    double bits
    BW2 .lit
    ADDI DARK
    JMP .store
.lit:
    ADDI LIT
.store:
    ST [cell]
    increase cell
    repeat_until_zero bits_left, .next_bit
    repeat_until_zero bytes_left, .next_byte
    RET
.endscope


; $0500 · Pace
; ============
; The Iskra gives this program no clock, so time is counted in instructions.
; The encoder measures how long each frame takes to draw and stores a wait
; that fills the rest. One loop is 11.6 us. A block is 256 loops and 14.4 us.
; Changing an instruction here means changing delay() in tools/native_video.py.
.org $0500

pace:
    ANDI 0                  ; the test bench counts a frame here, once per call
.wait:
    repeat_until_zero wait_loops, .wait
    if_equal wait_blocks, 0, .done
    decrease wait_blocks
    JMP .wait               ; wait_loops is 0 now and counts through 256
.done:
    RET


; $0600 · Halt
; ============
.org $0600
halt:
    JMP halt


; $0700 · Edges
; =============
; Most rows are a few solid stripes. They are stored as the columns where the
; shade changes. A column needs six bits, so up to four edges fit in as many
; bytes when the first column is split up among the spare bits:
;
;   edges  first byte          each further byte
;   0, 1   0 L cccccc          -             L is the shade of column 0,
;   2      100 L cccc          cc eeeeee     1 for lit
;   3      10100 L cc          cc eeeeee     c is the first column
;   4      1010100 L           cc eeeeee     e is a later column
;   5–8    170 + 2(n - 5) + L  one column in each of n bytes
;
; A first column of 0 in the short form means that the whole row is one shade.
; For example $60 is a lit row that turns dark at column 32.
.equ TWO_EDGES, 128
.equ THREE_EDGES, 160
.equ FOUR_EDGES, 168
.equ LISTED_EDGES, 170
.org $0700

; Write the edges to EDGES, followed by WIDTH as the end of the last stripe.
read_edges:
.scope
.reg slot, A7               ; next free place in EDGES
.reg first, B7
.reg count, B8
.reg column, B9
.reg spare, BB
    set shade, DARK
    set slot, EDGES + 1     ; the first edge is stored last, when complete
    if_at_least code, LISTED_EDGES, .listed
    if_at_least code, FOUR_EDGES, .four
    if_at_least code, THREE_EDGES, .three
    if_at_least code, TWO_EDGES, .two

    ADD code
    ANDI $3F
    ST first
    ADD code
    ANDI $40
    BW1 .one_or_none
    set shade, LIT
.one_or_none:
    if_not_equal first, 0, .store_first
    set slot, EDGES
    JMP .close

; Keep the leading bits of the first column and test the shade bit.
.two:
    set count, 1
    ADD code
    ANDI $0F
    ST first
    ADD code
    ANDI $10
    JMP .split
.three:
    set count, 2
    ADD code
    ANDI $03
    ST first
    ADD code
    ANDI $04
    JMP .split
.four:
    set count, 3
    ST first
    ADD code
    ANDI $01
.split:
    BW1 .next_split
    set shade, LIT

; Every further byte brings two more bits of the first column.
.next_split:
    CALL film_byte
    ST spare
    ADD spare
    ANDI $3F
    ST column
    CALL append_bit
    CALL append_bit
    ADD column
    CALL store_edge
    repeat_until_zero count, .next_split
.store_first:
    ADD first
    ST [EDGES]
.close:
    ADDI WIDTH
    CALL store_edge
    RET

.listed:
    set slot, EDGES
    ADD code
    ANDI 1
    BW1 .count_listed
    set shade, LIT
.count_listed:
    set count, 5
    ADD code
    ADDI 256 - LISTED_EDGES
    ST first                ; twice the number of edges beyond five
.two_less:
    if_at_least first, 2, .one_more
    JMP .next_listed
.one_more:
    ADD first
    SUBK.ST 2
    increase count
    JMP .two_less
.next_listed:
    CALL film_byte
    CALL store_edge
    repeat_until_zero count, .next_listed
    JMP .close

; Move the top bit of spare to the bottom of first.
append_bit:
    double spare
    BW2 .one
    double first
    RET
.one:
    ADD first
    ADD first
    ADDI 1
    ST first
    RET
.endscope


; $0800 · Stripes
; ===============
.org $0800

; Append the column in ACC to EDGES. Leaves RAM on the picture page.
store_edge:
.scope
.reg slot, A7
.reg value, B5
    ST value
    PAGE
    copy [slot], value
    increase slot
    use_page picture_at
    RET
.endscope

; Fill the row with alternating shades between the edges.
paint_stripes:
.scope
.reg slot, A7
.reg painted, B7            ; column reached so far
.reg edge, BB
.reg length, B5
    set slot, EDGES
    ST painted
.stripe:
    PAGE
    copy edge, [slot]
    increase slot
    use_page picture_at
    ADD edge
    SUB painted
    ST length
    copy painted, edge
.fill:
    copy [cell], shade
    increase cell
    repeat_until_zero length, .fill
    ADD shade
    XORI SWAP_SHADE
    ST shade
    if_not_equal painted, WIDTH, .stripe
    RET
.endscope


; $0900 · Copies
; ==============
; Rows are decoded from the top down. The row above already belongs to the new
; picture, while the row below still shows the previous one.
.org $0900

copy_row:
.scope
.reg from, A7
.reg from_page, B8
.reg held, BB
.reg next_held, B5
    if_equal code, SLIDE_LEFT, .slide_left
    if_equal code, SLIDE_RIGHT, .slide_right
    copy from_page, picture_at
    if_equal code, AS_ABOVE, .above
    ADD row_start
    ADDI ROW_STRIDE
    ST from
    BW2 .below_on_next_page
    JMP .copy_cell
.below_on_next_page:
    increase from_page
    JMP .copy_cell
.above:
    ADD row_start
    ADDI 256 - ROW_STRIDE
    ST from
    BW2 .copy_cell          ; a carry means no borrow, so the same page
    decrease from_page
.copy_cell:
    use_page from_page
    copy held, [from]
    use_page picture_at
    copy [cell], held
    increase from
    increase cell
    repeat_until_zero cells_left, .copy_cell
    RET

; Keep the first cell, move the others left and put it at the end.
.slide_left:
    copy held, [cell]
    ADD row_start
    ADDI 1
    ST from
    decrease cells_left
.pull:
    copy [cell], [from]
    increase from
    increase cell
    repeat_until_zero cells_left, .pull
    copy [cell], held
    RET

; Start with the last cell and hand each one on to its right neighbour.
.slide_right:
    ADD row_start
    ADDI WIDTH - 1
    ST from
    copy held, [from]
.push:
    copy next_held, [cell]
    copy [cell], held
    copy held, next_held
    increase cell
    repeat_until_zero cells_left, .push
    RET
.endscope
