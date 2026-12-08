#!/usr/bin/env python3
"""Extract the 1987 Model 80 prompt by executing its original drawing routine.

Requires unicorn==2.1.4 in a separate Python environment. No full ROM is emitted.
Usage: python extract-ps2-prompt.py ROM_DIRECTORY OUTPUT_JSON
"""
from pathlib import Path
import argparse
import hashlib
from unicorn import *
from unicorn.x86_const import *
import json
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('rom_directory', type=Path)
parser.add_argument('output_json', type=Path)
args = parser.parse_args()
rom = bytearray(131072)
for lane, (name, expected) in enumerate([
    ('15f6637.bin', '7d17aeeeaa1f579c02177dc1748fa7ded25fd143344830d7e2bffe727961c09d'),
    ('15f6639.bin', '3ca795bc54f2ddb3de18cabfca433e456456235b9ab9da63c1ab7203d19d117a'),
]):
    chip = (args.rom_directory / name).read_bytes()
    if len(chip) != 65536 or hashlib.sha256(chip).hexdigest() != expected:
        raise ValueError(f'{name}: unexpected ROM revision or corrupt image')
    rom[lane::2] = chip
rom = bytes(rom)
u=Uc(UC_ARCH_X86,UC_MODE_16);u.mem_map(0,0x100000);u.mem_write(0xe0000,rom)
for r,v in [(UC_X86_REG_CS,0xf000),(UC_X86_REG_DS,0xf000),(UC_X86_REG_ES,0xf000),(UC_X86_REG_SS,0),(UC_X86_REG_SP,0x8000)]: u.reg_write(r,v)
screen=[[32,7] for _ in range(2000)]; cursor=[0,0];frames=[]
def intr(u,n,_):
 assert n==0x10,n
 ax=u.reg_read(UC_X86_REG_AX); ah=ax>>8; bx=u.reg_read(UC_X86_REG_BX); cx=u.reg_read(UC_X86_REG_CX); dx=u.reg_read(UC_X86_REG_DX)
 if ah==1:return
 if ah==2:cursor[:]=[dx>>8,dx&255];return
 if ah==9:
  for i in range(cx):screen[cursor[0]*80+cursor[1]+i]=[ax&255,bx&255]
 elif ah==0x13:
  addr=u.reg_read(UC_X86_REG_ES)*16+u.reg_read(UC_X86_REG_BP)
  for i,ch in enumerate(u.mem_read(addr,cx)):screen[(dx>>8)*80+(dx&255)+i]=[ch,bx&255]
 elif ah==6:
  for row in range(cx>>8,(dx>>8)+1):
   for col in range(cx&255,(dx&255)+1):screen[row*80+col]=[32,bx>>8]
 else: raise Exception(hex(ax))
def code(u,addr,size,_):
 # Record at the delay call; skip the physical refresh-bit polling loop.
 if addr==0xf23f4:
  frames.append([c[:] for c in screen]);u.reg_write(UC_X86_REG_IP,0x2402)
 # Model the keyboard helper returning carry set: no F1 received.
 if addr==0xf3b3a:
  u.reg_write(UC_X86_REG_EFLAGS,u.reg_read(UC_X86_REG_EFLAGS)|1);u.reg_write(UC_X86_REG_IP,0x3b50)
 if addr==0xf3aa2 and len(frames)==4:u.emu_stop()
u.hook_add(UC_HOOK_INTR,intr);u.hook_add(UC_HOOK_CODE,code)
u.emu_start(0xf3a81,0xfffff,count=100000)
assert len(frames)==4
# Independently check the four arrow positions and invariant artwork.
for frame, row in zip(frames, [8, 7, 5, 3]):
 assert [(i // 80, i % 80) for i, cell in enumerate(frame) if cell[0] == 24] == [(row, 38)]
 assert frame[24*80+10][0] == ord('F') and frame[24*80+11][0] == ord('1')
 assert frame[20*80+10] == [25, 0x87]
for frame in frames[1:]:
 assert all(a == b or 24 in (a[0], b[0]) for a, b in zip(frames[0], frame))
for row in range(25): print(''.join(bytes([c[0]]).decode('cp437') for c in frames[0][row*80:row*80+80]))
# INT 10h font selection loads BP=6002h (e.g. E000:4754).
assert rom[0x6002 + 0xb3*16:0x6012 + 0xb3*16] == bytes([0x18]*16)
assert rom[0x6002 + 0xc4*16:0x6012 + 0xc4*16] == bytes(7) + b'\xff' + bytes(8)
used=sorted(set(c[0] for f in frames for c in f))
data={'columns':80,'rows':25,'glyphHeight':16,'cellWidth':9,'arrowRows':[8,7,5,3], 'frames':frames,'glyphs':{ch:rom[0x6002+ch*16:0x6012+ch*16].hex() for ch in used}}
args.output_json.write_text(json.dumps(data,separators=(',',':'))+'\n')
