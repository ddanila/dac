; INFO.COM, an original TOS/M teaching program inspired by Solovyev (1991).
; z80asm -o info.com info.asm
org 100h
bdos: equ 5
        ld (oldsp),sp
        ld sp,stack
        ld a,(5dh)             ; first character of default FCB filename
        cp 'B'
        jp z,batch
        cp 'P'
        jp z,printer
        cp 'V'
        jp z,video
        cp 'K'
        jp z,keyboard
        cp 'D'
        jp z,directory
        cp 'S'
        jp z,stackdemo
        ld de,usage
        call puts
        ld hl,5dh
        ld b,8
show:   ld e,(hl)
        push bc
        push hl
        ld c,2
        call bdos
        pop hl
        pop bc
        inc hl
        djnz show
done:   ld de,newline
        call puts
        ld sp,(oldsp)
        ret
puts:   ld c,9
        jp bdos
video:  ld de,caption
        call puts
        ; Bound the effect to one row, even during the delay.
        ld hl,row
        ld de,3000h+80*4
        ld bc,rowend-row
        call paint
        ld hl,inverse
        ld de,3000h+80*4+8
        ld bc,1
        call paint
        call delay
        ld hl,normal
        ld de,3000h+80*4+13
        ld bc,1
        call paint
        ld hl,row
        ld de,3000h+80*6
        ld bc,rowend-row
        call paint
        ld hl,normal
        ld de,3000h+80*6+13
        ld bc,1
        call paint
        call delay
        ld hl,inverse
        ld de,3000h+80*6+8
        ld bc,1
        call paint
        ld de,finished
        call puts
        jp done
; TOS/M 1.0 transient bank 22h. LDIR reads source 2 and writes
; destination 0. No stack or BIOS access with the split map active.
paint:  di
        ld a,2
        out (24h),a
        ldir
        ld a,22h
        out (24h),a
        ei
        ret
delay:  ld b,3
outer:  ld hl,0
inner:  dec hl
        ld a,h
        or l
        jr nz,inner
        djnz outer
        ret
printer:
        ld de,printing
        call puts
        ld hl,2000
pad:    push hl
        ld e,0
        ld c,5
        call bdos
        pop hl
        dec hl
        ld a,h
        or l
        jr nz,pad
        ld hl,proof
next:   ld e,(hl)
        ld a,e
        or a
        jp z,printed
        push hl
        ld c,5
        call bdos
        pop hl
        inc hl
        jr next
printed: ld de,proof
        call puts
        jp done
keyboard:
        ld de,ask
        call puts
        ; No BDOS console polling between the two raw receiver reads.
        call receive
        jr c,timeout
        ld (prefix),a
        call receive
        jr c,timeout
        ld (key),a
        ld de,packet
        call puts
        ld a,(prefix)
        call hex
        ld e,' '
        ld c,2
        call bdos
        ld a,(key)
        call hex
        jp done
timeout: ld de,miss
        call puts
        jp done
receive: ld b,10
        ld hl,0
poll:   in a,(0eh)
        bit 0,a
        jr nz,ready
        dec hl
        ld a,h
        or l
        jr nz,poll
        djnz poll
        scf
        ret
ready:  ld a,1
        out (0eh),a
        in a,(0eh)
        and 70h
        jr nz,bad
        in a,(0ch)
        or a
        ret
bad:    in a,(0ch)
        ld a,30h
        out (0eh),a
        scf
        ret
hex:    push af
        rrca
        rrca
        rrca
        rrca
        call nibble
        pop af
nibble: and 15
        add a,90h
        daa
        adc a,40h
        daa
        ld e,a
        ld c,2
        jp bdos
directory:
        ld de,dma
        ld c,26
        call bdos
        ld de,fcb
        ld c,17                ; search first, drive B
        call bdos
        cp 0ffh
        ld de,missing
        jr z,report
        add a,a
        add a,a
        add a,a
        add a,a
        add a,a
        ld l,a
        ld h,0
        ld de,dma+1
        add hl,de
        ld de,filename
        ld bc,11
        ldir
        ld de,found
report: call puts
        ld de,80h
        ld c,26
        call bdos
        jp done
stackdemo:
        call menu
        ld de,returned
        call puts
        jp done
menu:   ld (returnsp),sp
        ld b,7
nested: djnz deeper
        ld sp,(returnsp)      ; discard only our own recursive frames
        ret
deeper: call nested
        ret
 ; Examples 14-15. Decode two in-memory records in reverse order.
 ; Never install a startup file or execute the displayed commands.
batch:  ld de,batchtitle
        call puts
        ld hl,records+128
        call record
        ld de,arrow
        call puts
        ld hl,records
        call record
        jp done
record: ld b,(hl)
loop:   inc hl
        ld e,(hl)
        push hl
        push bc
        ld c,2
        call bdos
        pop bc
        pop hl
        djnz loop
        ret
records: db 6,'B:INFO',0
        ds 120,1ah
        db 6,'DIR B:',0
        ds 120,1ah
batchtitle: db 'RAM only. Stored B:INFO then DIR B:',13,10,'Replay order = $'
arrow:  db ' then $'
usage:  db 'INFO 1991   VIDEO  KEYS  PRINT  DIR  STACK  BATCH',13,10,'FCB name [8] = $'
caption: db 12,'INFO 1991    WATCH THE OUTSIDE FIELD',13,10
        db 'Upper row starts reverse first. Lower row sets the end first.',13,10,'$'
row:    db '        ',80h,'MENU',' ',' OUTSIDE ',80h
rowend:
inverse: db 90h
normal: db 80h
finished: db 13,10,10,10,10,10,10,'Both rows now match.$'
printing: db 'Sending 2000 NUL bytes to LST',13,10,'$'
proof:  db 'INFO 1991 PRINT OK',13,10,0,'$'
ask:    db 'Press A or Shift+A now',13,10,'$'
packet: db 'S600 bytes = $'
miss:   db 'No clean pair. Try B:INFO KEYS again.$'
found:  db 'Private DMA found '
filename: ds 11
        db '$'
missing: db 'INFO.COM not found on B$'
returned: db 'Seven levels back at menu$'
newline: db 13,10,'$'
fcb:    db 2,'INFO    COM'
        ds 24
prefix: db 0
key:    db 0
returnsp: dw 0
oldsp:  dw 0
dma: equ 1000h
stack: equ 2000h
