
.org 0
 ST B0
 ST A0
 ADDI 254
 PAGE
 ADDI 165
 ST [A0]
 ADD [A0]
 XORI 165
 BNW1 fault
 PAGE
 ST B9
 ADDI 16
 ST B7
 CALL select
 ADDI 12
 XCHG
 ADDI 11
 IO
 ANDI 0
zone:
 CALL select
 ADDI 12
 CALL waitword
 ANDI 0
 ST A0
 ADD B7
 PAGE
word:
 ADDI 13
 CALL waitword
 ST [A0]
 ADD [A0]
 ADD B9
 ST B9
 ADD A0
 ADDK.ST 1
 ADD A0
 XORI 0
 BNW1 word
 PAGE
 ADD B7
 ADDK.ST 1
 ADD B7
 XORI 255
 BNW1 zone
 ADD B9
 XORI 212
 BNW1 fault
 CALL crt
 ADDI 15
 CALL put

 CALL arm
 ST A4
reset:
 ADDI 8
 ST A1
 ADDI 16
 ST B1
next:
 CALL keys
 ADD A4
 XORI 0
 BNW1 next
 CALL get
 ST BE
 ADD BE
 XORI 255
 BW1 reset
 CALL get
 ST BC
 CALL crt
 CALL show
 CALL delay
 JMP next
select:
 ADDI 8
 XCHG
 ANDI 0
 IO
 ANDI 0
 RET
waitword:
 IO
status:
 ST B8
 ADD B8
 XORI 2
 BW1 ready
 ADD B8
 XORI 1
 BNW1 fault
 ADDI 4
 IO
 JMP status
ready:
 XCHG
 RET
fault:
 CALL crt
 ADDI 69
 CALL put
 CALL error

.org $0100
get:

 ADD B1
 PAGE
 ADD [A1]
 ST BD
advanceptr:
 ADD A1
 ADDK.ST 1
 ADD A1
 XORI 0
 BNW1 nowrap
 ADD B1
 ADDK.ST 1

nowrap:
 ADD B2
 PAGE
 ADD BD
 RET
crt:
 ADDI 5
 XCHG
 ANDI 0
 IO
 ANDI 0
 RET
put:
 XCHG
 ADDI 9
 IO
 ANDI 0
 RET
arm:
 ADDI 1
 XCHG
 ANDI 0
 IO
 ANDI 0
 ADDI 13
 IO
 ANDI 0
 ADDI 2
 IO
 ANDI 0
 RET
keys:
 ADDI 1
 XCHG
 ANDI 0
 IO
 XORI 6
 BNW1 nokey
 ADDI 4
 IO
 ANDI 0
 XCHG
 ST BF
 CALL arm
 ADD BF
 XORI 81
 BW1 toggle
 ADD BF
 XORI 78
 BW1 stop
 ADD BF
 XORI 0
 BNW1 nokey
 ST A4
 JMP rewind
stop:
 ADDI 1
 ST A4
 CALL crt
 ADDI 3
 CALL put
rewind:
 ADDI 8
 ST A1
 ADDI 16
 ST B1
 RET
toggle:
 ADD A4
 XORI 1
 ST A4
nokey:
 RET

.org $0200
show:
 CALL mode
 ADDI 1
 CALL put
 ST A3
 ADDI 1
 ST B2
 ADDI 16
 ST B3
row:
 ADD A3
 ST A2
 ADDI 64
 ST B4
 CALL rowcode
 ST BA
 ADD BA
 XORI 0
 BW1 skip
 ADD BA
 XORI 129
 BW1 packed

 ADD BA
 XORI 159
 BW1 span
 ADD BA
 ADDI 96
 BW2 run
 ADD BA
 ADDI 126
 BW2 flipcells
 JMP run
flipcells:
 CALL sparse
 JMP skip
span:
 CALL slice
 JMP paint

run:
 ADD BA
 ADDI 127
 BW2 literal
 ADD BA
 ADDI 191
 BW2 white
 ADDI 32
 ST B6
 ADD BA
 ST B5
 JMP emit
white:
 ADDI 118
 ST B6
 ADD BA
 ADDI 192
 ST B5
 JMP emit
literal:
 ADD BA
 ANDI 127
 ST B6
 ADDI 1
 ST B5
emit:
 ADD B6
 ST [A2]
 ADD A2
 ADDK.ST 1
 ADD B4
 SUBK.ST 1
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 emit
 ADD B4
 XORI 0
 BW1 paint
 CALL get
 ST BA
 JMP run
packed:
 CALL unpack
paint:
 CALL draw
skip:
 ADD B3
 SUBK.ST 1
 ADD B3
 XORI 0
 BW1 done
 ADDI 13
 CALL put
 ADDI 10
 CALL put
 ADD A3
 ADDI 64
 ST A3
 BW2 incpage
 JMP row
incpage:
 ADD B2
 ADDK.ST 1
 JMP row
done:
 RET

.org $0300
draw:
 ADD A3
 ST A2
 ADDI 64
 ST B5
send:
 ADD [A2]
 CALL put
 ADD A2
 ADDK.ST 1
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 send
 JMP drawn
.org $0380
drawn:
 RET

.org $0400
unpack:
 ADDI 8
 ST B5
octet:
 CALL get
 ST BA
 ADDI 8
 ST BB
pixel:
 ADD BA
 ADD BA
 ST BA
 BW2 light
 ADDI 32
 JMP store
light:
 ADDI 118
store:
 ST [A2]
 ADD A2
 ADDK.ST 1
 ADD BB
 SUBK.ST 1
 ADD BB
 XORI 0
 BNW1 pixel
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 octet
 RET

.org $0500
delay:
 ANDI 0

spin:
 ADD BC
 SUBK.ST 1
 ADD BC
 XORI 0
 BNW1 spin
 ADD BE
 XORI 0
 BW1 finished
 ADD BE
 SUBK.ST 1
 JMP spin
finished:
 RET
.org $0600
error:
 JMP error

.org $0700
mode:
 CALL get
 ST B0
 ADD B0
 XORI 4
 BNW1 dispatch
 CALL dictionary
 CALL get
 ST B0
dispatch:
 ADD B0
 XORI 2
 BW1 mask
 ADD B0
 XORI 3
 BNW1 other
 CALL patches
other:
 ST A5
 ST A6
 RET
mask:
 CALL get
 ST A5
 CALL get
 ST A6
 RET
rowcode:
 ADD B0
 XORI 2
 BW1 masked
 ADD B0
 XORI 1
 BW1 inverse
 ADD B0
 XORI 3
 BW1 repaint
 RET
masked:
 ADD B3
 XORI 8
 BNW1 shift
 ADD A6
 ST A5
shift:
 ADD A5
 ADD A5
 ST A5
 BW2 changed
 RET
changed:
 CALL compact
 RET
inverse:
 ADD B2
 PAGE
invert:
 ADD [A2]
 XORI 86
 ST [A2]
 ADD A2
 ADDK.ST 1
 ADD B4
 SUBK.ST 1
 ADD B4
 XORI 0
 BNW1 invert
repaint:
 ADD B2
 PAGE
 CALL draw
 RET

.org $0800
slice:
 CALL get
 ADD A3
 ST A2
 CALL get
 ST B5
copyspan:
 CALL get
 ST [A2]
 ADD A2
 ADDK.ST 1
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 copyspan
 RET
sparse:
 ADD BA
 ADDI 127
 ST B5
edit:
 CALL get
 ST B6
 ADD B6
 ADD A2
 ST A2
 ADD B6
 XORI 0
 BW1 togglecell
right:
 ADDI 9
 CALL put
 ADD B6
 SUBK.ST 1
 ADD B6
 XORI 0
 BNW1 right
togglecell:
 ADD [A2]
 XORI 86
 ST [A2]
 ADD [A2]
 CALL put
 ADD A2
 ADDK.ST 1
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 edit
 RET

.org $0900
dictionary:
 CALL get
 ST B7
 ADDI 5
 ST B2
 ST A7
entry:
 ADDI 16
 ST B6
dictbyte:
 CALL get
 ST [A7]
 ADD A7
 ADDK.ST 1
 ADD B6
 SUBK.ST 1
 ADD B6
 XORI 0
 BNW1 dictbyte
 ADD A7
 XORI 0
 BNW1 same
 ADD B2
 ADDK.ST 1
same:
 ADD B7
 SUBK.ST 1
 ADD B7
 XORI 0
 BNW1 entry
 RET

.org $0a00
patches:
 CALL get
 ST B7
patch:
 CALL get
 ST BA
 ADDI 1
 ST B2
vertical:
 ADD BA
 ADDI 240
 BW2 downpage
 JMP horizontal
downpage:
 ADD BA
 ADDI 240
 ST BA
 ADD B2
 ADDK.ST 1
 JMP vertical
horizontal:
 ADD BA
 ADD BA
 ST BA
 ADD BA
 ADD BA
 ST A2
 CALL get
 ST BA
 ADDI 5
 ST B8
tilepage:
 ADD BA
 ADDI 240
 BW2 nexttile
 JMP tileptr
nexttile:
 ADD BA
 ADDI 240
 ST BA
 ADD B8
 ADDK.ST 1
 JMP tilepage
tileptr:
 ADDI 4
 ST BB
times:
 ADD BA
 ADD BA
 ST BA
 ADD BB
 SUBK.ST 1
 ADD BB
 XORI 0
 BNW1 times
 ADD BA
 ST A7
 ADDI 4
 ST BB
tilerow:
 ADDI 4
 ST B6
tilecell:
 ADD B8
 PAGE
 ADD [A7]
 ST BA
 ADD B2
 PAGE
 ADD BA
 ST [A2]
 ADD A7
 ADDK.ST 1
 ADD A2
 ADDK.ST 1
 ADD B6
 SUBK.ST 1
 ADD B6
 XORI 0
 BNW1 tilecell
 ADD A2
 ADDI 60
 ST A2
 ADD BB
 SUBK.ST 1
 ADD BB
 XORI 0
 BNW1 tilerow
 ADD B7
 SUBK.ST 1
 ADD B7
 XORI 0
 BNW1 patch
 RET

.org $0c00
compact:
 CALL get
 ST BA
 ADD BA
 ADDI 64
 BW2 oneedit
 ADD BA
 ADDI 68
 BW2 move
 ADD BA
 XORI 187
 BW1 spanxor
 ADD BA
 ADDI 76
 BW2 edits
 ADD BA
 XORI 179
 BW1 move
 ADD BA
 XORI 178
 BW1 bits
 CALL ends
 CALL stripes
 JMP paintrow
bits:
 CALL unpack
 JMP paintrow
oneedit:
 ADD BA
 ANDI 63
 ADD A3
 ST A2
 CALL flip
 JMP paintrow
move:
 CALL relocate
 JMP paintrow
edits:
 ADD BA
 ADDI 78
 ST B5
another:
 CALL get
 ADD A3
 ST A2
 CALL flip
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 another
 JMP paintrow
spanxor:
 CALL get
 ADD A3
 ST A2
 CALL get
 ST B5
xorloop:
 CALL flip
 ADD A2
 ADDK.ST 1
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 xorloop
paintrow:
 CALL draw
 RET
flip:
 ADD [A2]
 XORI 86
 ST [A2]
 RET

.org $0d00
ends:
 ADDI 32
 ST B6
 ADDI 65
 ST A7
 ADD BA
 ADDI 86
 BW2 many
 ADD BA
 ADDI 88
 BW2 four
 ADD BA
 ADDI 96
 BW2 three
 ADD BA
 ADDI 128
 BW2 two
 ADD BA
 ANDI 63
 ST B7
 ADD BA
 ANDI 64
 BW1 solid
 CALL colour
solid:
 ADD B7
 XORI 0
 BNW1 finish
 ADDI 64
 ST A7
 JMP lastend
four:
 ADDI 3
 ST B8
 ST B7
 ADD BA
 ANDI 1
 JMP testlight
three:
 ADDI 2
 ST B8
 ADD BA
 ANDI 3
 ST B7
 ADD BA
 ANDI 4
 JMP testlight
two:
 ADDI 1
 ST B8
 ADD BA
 ANDI 15
 ST B7
 ADD BA
 ANDI 16
testlight:
 BW1 continuation
 CALL colour
continuation:
 CALL get
 ST BB
 ADD BB
 ANDI 63
 ST B9
 CALL appendbit
 CALL appendbit
 ADD B9
 CALL pushend
 ADD B8
 SUBK.ST 1
 ADD B8
 XORI 0
 BNW1 continuation
finish:
 ADD B7
 ST [$40]
lastend:
 ADDI 64
 CALL pushend
 RET
colour:
 ADDI 118
 ST B6
 RET
appendbit:
 ADD BB
 ADD BB
 ST BB
 BW2 bitone
 ADD B7
 ADD B7
 ST B7
 RET
bitone:
 ADD B7
 ADD B7
 ADDI 1
 ST B7
 RET
many:
 ADD BA
 ANDI 1
 BW1 dark
 CALL colour
dark:
 ADDI 64
 ST A7
 ADDI 5
 ST B8
 ADD BA
 ADDI 86
 ST B7
pair:
 ADD B7
 ADDI 254
 BW2 inc
 JMP literalends
inc:
 ADD B7
 SUBK.ST 2
 ADD B8
 ADDK.ST 1
 JMP pair
literalends:
 CALL get
 CALL pushend
 ADD B8
 SUBK.ST 1
 ADD B8
 XORI 0
 BNW1 literalends
 JMP lastend

.org $0e00
pushend:
 ST B5
 PAGE
 ADD B5
 ST [A7]
 ADD A7
 ADDK.ST 1
 ADD B2
 PAGE
 RET
stripes:
 ADDI 64
 ST A7
 ST B7
stripe:
 PAGE
 ADD [A7]
 ST BB
 ADD A7
 ADDK.ST 1
 ADD B2
 PAGE
 ADD BB
 SUB B7
 ST B5
 ADD BB
 ST B7
fillstripe:
 ADD B6
 ST [A2]
 ADD A2
 ADDK.ST 1
 ADD B5
 SUBK.ST 1
 ADD B5
 XORI 0
 BNW1 fillstripe
 ADD B6
 XORI 86
 ST B6
 ADD B7
 XORI 64
 BNW1 stripe
 RET

.org $0f00
relocate:
 ADD BA
 XORI 188
 BW1 left
 ADD BA
 XORI 189
 BW1 rightshift
 ADD B2
 ST B8
 ADD BA
 XORI 179
 BW1 previous
 ADD A3
 ADDI 64
 ST A7
 BW2 plus
 JMP copy
plus:
 ADD B8
 ADDK.ST 1
 JMP copy
previous:
 ADD A3
 ADDI 192
 ST A7
 BW2 copy
 ADD B8
 SUBK.ST 1
copy:
 ADD B8
 PAGE
 ADD [A7]
 ST BB
 ADD B2
 PAGE
 ADD BB
 ST [A2]
 ADD A7
 ADDK.ST 1
 ADD A2
 ADDK.ST 1
 ADD B4
 SUBK.ST 1
 ADD B4
 XORI 0
 BNW1 copy
 RET
left:
 ADD A3
 ADDI 1
 ST A7
 ADD [A2]
 ST BB
 ADD B4
 SUBK.ST 1
slide:
 ADD [A7]
 ST [A2]
 ADD A7
 ADDK.ST 1
 ADD A2
 ADDK.ST 1
 ADD B4
 SUBK.ST 1
 ADD B4
 XORI 0
 BNW1 slide
 ADD BB
 ST [A2]
 RET
rightshift:
 ADD A3
 ADDI 63
 ST A7
 ADD [A7]
 ST BB
rotate:
 ADD [A2]
 ST B5
 ADD BB
 ST [A2]
 ADD B5
 ST BB
 ADD A2
 ADDK.ST 1
 ADD B4
 SUBK.ST 1
 ADD B4
 XORI 0
 BNW1 rotate
 RET
