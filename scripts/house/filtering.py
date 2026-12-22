"""Use Blender's own Open Image Denoise lightmap filter where available."""
import bpy
import ctypes as C
import numpy as np
from pathlib import Path

def oidn(rgb):
    root=Path(bpy.app.binary_path).parent
    paths=[root/'../Resources/lib/libOpenImageDenoise.dylib',root/'lib/libOpenImageDenoise.so',root/'OpenImageDenoise.dll']
    lib=C.CDLL(str(next(path for path in paths if path.exists())))
    ptr=C.c_void_p
    lib.oidnNewDevice.restype=ptr
    lib.oidnNewFilter.restype=ptr
    device=ptr(lib.oidnNewDevice(1))
    lib.oidnSetDeviceInt(device,b'numThreads',5)
    lib.oidnCommitDevice(device)
    filt=ptr(lib.oidnNewFilter(device,b'RT'))
    def check():
        msg=C.c_char_p()
        if lib.oidnGetDeviceError(device,C.byref(msg)):raise RuntimeError(msg.value)
    try:
        check()
        rgb=np.ascontiguousarray(rgb,dtype='f')
        result=np.empty_like(rgb)
        for key,a in [(b'color',rgb),(b'output',result)]:
            lib.oidnSetSharedFilterImage(filt,key,ptr(a.ctypes.data),3,C.c_size_t(a.shape[1]),C.c_size_t(a.shape[0]),
                                         C.c_size_t(0),C.c_size_t(0),C.c_size_t(0))
        lib.oidnSetFilterBool(filt,b'hdr',1); lib.oidnCommitFilter(filt)
        check()
        lib.oidnExecuteFilter(filt)
        check()
        return result
    finally:
        lib.oidnReleaseFilter(filt)
        lib.oidnReleaseDevice(device)

def trim_filter(image, charts):
    """Filter short islands along the grain and re-extend their borders.

    OIDN handles large planes well. Narrow mouldings sometimes only get
    two pixels across. Use the chart itself as a hard filter boundary.
    """
    res=len(image)
    def smooth(p,radius,axis):
        line=p.swapaxes(0,axis)
        k=np.arange(len(line))
        sums=np.concatenate([np.zeros_like(line[:1]),line.cumsum(axis=0)])
        start=np.maximum(0,k-radius)
        stop=np.minimum(len(line),k+radius+1)
        return ((sums[stop]-sums[start])/(stop-start)[:,None,None]).swapaxes(axis,0)
    for coords in charts:
        u,v=(coords.min(0)*res).astype(int)
        right,top=(coords.max(0)*res).astype(int)
        y=res-1-top
        if top-v>11:continue
        region=image[y:res-v,u:right+1].astype('f')
        strip=smooth(region,4,1)
        strip=smooth(strip,1,0)
        result=strip*.88+region*.12
        image[y-4:res-v+4,u-4:right+5]=np.pad(result,((4,4),(4,4),(0,0)),mode='edge')
    return image
