from pathlib import Path
import struct,sys
def chunk(key,data):
    return key.encode('ascii')+struct.pack('>I',8+len(data))+data
parts=[]
for key,side in zip('icp4 ic11 icp5 ic12 ic07 ic13 ic08 ic14 ic09 ic10'.split(),[16,16,32,32,128,128,256,256,512,512]):
    retina=len(parts)%2
    file=Path('build/UNIT.iconset')/('icon_%dx%d%s.png'%(side,side,'@2x' if retina else ''))
    data=file.read_bytes()
    assert struct.unpack('>II',data[16:24])==(side*(1+retina),)*2
    parts.append(chunk(key,data))
Path(sys.argv[1]).write_bytes(chunk('icns',b''.join(parts)))
