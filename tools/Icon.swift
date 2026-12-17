import CoreGraphics
import ImageIO
import Foundation

let dir=URL(fileURLWithPath:CommandLine.arguments[1])
for side in [16,32,128,256,512] {
    for scale in [1,2] {
        let w=side*scale
        let ctx=CGContext(data:nil,width:w,height:w,bitsPerComponent:8,bytesPerRow:w*4,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.scaleBy(x:CGFloat(w)/1024,y:CGFloat(w)/1024)
        let tile=CGPath(roundedRect:CGRect(x:100,y:100,width:824,height:824),cornerWidth:186,cornerHeight:186,transform:nil)
        ctx.saveGState()
        ctx.setShadow(offset:CGSize(width:0,height:-CGFloat(w)*0.012),blur:CGFloat(w)*0.025,color:CGColor(gray:0,alpha:0.2))
        ctx.setFillColor(CGColor(gray:1,alpha:1))
        ctx.addPath(tile);ctx.fillPath()
        ctx.restoreGState()
        ctx.setStrokeColor(CGColor(gray:0.035,alpha:1))
        ctx.setLineWidth(139)
        ctx.move(to:CGPoint(x:291,y:745));ctx.addLine(to:CGPoint(x:291,y:454))
        ctx.addCurve(to:CGPoint(x:611,y:454),control1:CGPoint(x:291,y:249),control2:CGPoint(x:611,y:249))
        ctx.addLine(to:CGPoint(x:611,y:745));ctx.strokePath()
        ctx.translateBy(x:776,y:343)
        ctx.setStrokeColor(CGColor(red:0.01,green:0.73,blue:0.30,alpha:1))
        ctx.setLineWidth(30)
        for _ in 0..<4 {
            ctx.move(to:CGPoint(x:-101,y:0));ctx.addLine(to:CGPoint(x:101,y:0));ctx.strokePath();ctx.rotate(by:.pi/4)
        }
        let path=dir.appendingPathComponent("icon_\(side)x\(side)"+(scale==2 ? "@2x":"")+".png")
        let out=CGImageDestinationCreateWithURL(path as CFURL,"public.png" as CFString,1,nil)!
        CGImageDestinationAddImage(out,ctx.makeImage()!,nil)
        precondition(CGImageDestinationFinalize(out))
    }
}
