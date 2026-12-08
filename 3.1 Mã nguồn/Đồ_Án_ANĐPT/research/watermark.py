"""ComNgon DCT_PAIR_V1 research only. No claim of collusion resistance or attribution proof.
64-bit packet: domain(16) + identifier(32) + CRC16(16), spatial repetition over Y DCT blocks.
Uses public deterministic placement, so an informed attacker can remove/forge the mark.
"""
import argparse
import binascii
import json
import math
from pathlib import Path
import cv2
import numpy as np

SIZE = 512
STRENGTH = 32.0
# Orthonormal 8x8 DCT basis. Batched matmul avoids thousands of Python cv2.dct calls.
T = np.array([[math.sqrt(1/8 if k == 0 else 2/8) * math.cos(math.pi*(2*n+1)*k/16)
               for n in range(8)] for k in range(8)], dtype=np.float32)
ORDER = np.random.default_rng(20261127).permutation(4096)

def packet(code, domain):
    raw = (b'CF' if domain == 'recipient' else b'CO') + bytes.fromhex(code)
    return np.unpackbits(np.frombuffer(raw + binascii.crc_hqx(raw, 0xffff).to_bytes(2, 'big'), dtype=np.uint8))

def coefficients(frame):
    y = cv2.cvtColor(cv2.resize(frame, (SIZE, SIZE)), cv2.COLOR_BGR2YCrCb)[:, :, 0].astype(np.float32)
    blocks = y.reshape(64,8,64,8).transpose(0,2,1,3).reshape(4096,8,8)
    return y, T @ blocks @ T.T

def embed(frame, code, domain):
    y, d = coefficients(frame)
    bits = np.tile(packet(code, domain), 64)
    a, b = d[ORDER,2,3], d[ORDER,3,2]
    direction = bits.astype(np.float32)*2 - 1
    change = np.maximum(0, STRENGTH - direction*(a-b))/2
    d[ORDER,2,3] += direction*change
    d[ORDER,3,2] -= direction*change
    reconstructed = (T.T @ d @ T).reshape(64,64,8,8).transpose(0,2,1,3).reshape(SIZE,SIZE)
    delta = cv2.resize(reconstructed-y, (frame.shape[1],frame.shape[0]), interpolation=cv2.INTER_LINEAR)
    color = cv2.cvtColor(frame, cv2.COLOR_BGR2YCrCb).astype(np.float32)
    color[:,:,0] = np.clip(color[:,:,0]+delta,0,255)
    return cv2.cvtColor(color.astype(np.uint8), cv2.COLOR_YCrCb2BGR)

def votes(frame):
    _, d = coefficients(frame)
    return (d[ORDER,2,3] - d[ORDER,3,2]).reshape(64,64).mean(axis=0)

def decode(v):
    bits = (v>0).astype(np.uint8)
    raw = np.packbits(bits).tobytes()
    valid = raw[:2] in [b'CF',b'CO'] and binascii.crc_hqx(raw[:6],0xffff) == int.from_bytes(raw[6:8],'big')
    return {'valid':bool(valid), 'code':raw[2:6].hex().upper() if valid else None,
            'domain':('recipient' if raw[:2] == b'CF' else 'owner') if valid else None,
            'meanMargin':float(np.mean(np.abs(v))), 'bits':bits.tolist()}

def extract_video(path):
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    if not cap.isOpened() or not 0 < count/fps <= 31: raise ValueError('VIDEO_DURATION_LIMIT')
    rows = []
    for index in np.linspace(0,max(0,count-1),min(16,count)).astype(int):
        cap.set(cv2.CAP_PROP_POS_FRAMES,int(index))
        ok, frame = cap.read()
        if ok: rows.append(votes(frame))
    cap.release()
    if not rows: raise ValueError('NO_FRAMES')
    result = decode(np.mean(rows,axis=0))
    result['sampledFrames'] = len(rows)
    result.pop('bits')
    return result

def ssim(a,b):
    a=cv2.cvtColor(a,cv2.COLOR_BGR2GRAY).astype(np.float64)
    b=cv2.cvtColor(b,cv2.COLOR_BGR2GRAY).astype(np.float64)
    mu1=cv2.GaussianBlur(a,(11,11),1.5); mu2=cv2.GaussianBlur(b,(11,11),1.5)
    var1=cv2.GaussianBlur(a*a,(11,11),1.5)-mu1*mu1
    var2=cv2.GaussianBlur(b*b,(11,11),1.5)-mu2*mu2
    cov=cv2.GaussianBlur(a*b,(11,11),1.5)-mu1*mu2
    return float(np.mean(((2*mu1*mu2+6.5025)*(2*cov+58.5225))/((mu1*mu1+mu2*mu2+6.5025)*(var1+var2+58.5225))))

def quality(a,b):
    mse=float(np.mean((a.astype(np.float64)-b)**2))
    return {'psnrDb':10*math.log10(255**2/mse) if mse else None,'ssim':ssim(a,b)}

def lab(directory, code):
    out=Path(directory); out.mkdir(parents=True,exist_ok=True)
    # Reproducible textured illustration, no copyrighted image dependency.
    y,x=np.indices((512,768)); rng=np.random.default_rng(17)
    sample=np.stack([(x*0.2+y*0.1)%220+15, (y*0.3+25*np.sin(x/25))%220+15, (x*0.1+y*0.2)%220+15],axis=2)
    sample=np.clip(sample+rng.normal(0,8,sample.shape),0,255).astype(np.uint8)
    cv2.circle(sample,(380,240),100,(35,155,220),-1)
    cv2.putText(sample,'ComNgon Research',(60,420),cv2.FONT_HERSHEY_SIMPLEX,1.5,(245,245,245),3)
    marked=embed(sample,code,'owner')
    cv2.imwrite(str(out/'original.png'),sample); cv2.imwrite(str(out/'watermarked.png'),marked)
    attacks=[('original',marked),('jpeg_q50',cv2.imdecode(cv2.imencode('.jpg',marked,[cv2.IMWRITE_JPEG_QUALITY,50])[1],1)),
             ('resize_50',cv2.resize(marked,(384,256))),('crop_10_percent',marked[25:-25,38:-38])]
    rows=[]
    expected=packet(code,'owner')
    for name, frame in attacks:
        cv2.imwrite(str(out/(name+'.png')),frame)
        result=decode(votes(frame))
        bits=result.pop('bits')
        aligned=cv2.resize(frame,(sample.shape[1],sample.shape[0]))
        rows.append({'attack':name,**result,'bitAccuracy':float(np.mean(np.array(bits)==expected)),
                     'identified':bool(result['valid'] and result['code']==code),**quality(sample,aligned)})
    return {'method':'DCT_PAIR_V1','domain':'owner','strength':STRENGTH,'baseline':quality(sample,marked),'trials':rows,
            'extractionSuccessRate':sum(r['identified'] for r in rows)/len(rows),'sampleCount':len(rows),
            'limitations':'One synthetic image, public placement, not robust to arbitrary crop/rotation/collusion. CRC is error detection, not authentication.'}

def main():
    p=argparse.ArgumentParser(); p.add_argument('mode',choices=['embed-video','extract-video','lab']); p.add_argument('--input'); p.add_argument('--output'); p.add_argument('--code'); args=p.parse_args()
    if args.mode=='lab': result=lab(args.output,args.code)
    elif args.mode=='extract-video': result=extract_video(args.input)
    else:
        cap=cv2.VideoCapture(args.input); fps=cap.get(cv2.CAP_PROP_FPS) or 24
        w=int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); h=int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)); count=int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        if not (0<w<=1920 and 0<h<=1080 and 0<fps<=60 and 0<count/fps<=31): raise ValueError('VIDEO_LIMIT')
        writer=cv2.VideoWriter(args.output,cv2.VideoWriter_fourcc(*'FFV1'),fps,(w,h))
        if not writer.isOpened(): raise ValueError('ENCODER_UNAVAILABLE')
        q=[]
        for i in range(min(count,int(fps*30))):
            ok,frame=cap.read()
            if not ok: break
            marked=embed(frame,args.code,'recipient'); writer.write(marked)
            if i%max(1,int(fps))==0: q.append(quality(frame,marked))
        writer.release(); cap.release()
        result={'frames':i+1,'fps':fps,'psnrDb':float(np.mean([r['psnrDb'] for r in q])), 'ssim':float(np.mean([r['ssim'] for r in q]))}
    print(json.dumps(result,allow_nan=False))
if __name__=='__main__': main()
