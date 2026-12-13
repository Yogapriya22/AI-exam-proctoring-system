import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

/**
 * Webcam via the browser getUserMedia API.
 * ref.capture() -> Base64 JPEG data URL (or null)
 */
const Webcam = forwardRef(function Webcam({ onError, onStop, className = "" }, ref) {
  const video = useRef(null);
  const canvas = useRef(document.createElement("canvas"));
  const stream = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let dead = false;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false })
      .then((s) => {
        if (dead) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        video.current.srcObject = s;
        s.getVideoTracks()[0].addEventListener("ended", () => onStop?.());
      })
      .catch(() => onError?.("Camera access was blocked. Allow camera permission and reload."));
    return () => {
      dead = true;
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useImperativeHandle(ref, () => ({
    capture(quality = 0.7) {
      const v = video.current;
      if (!v || !v.videoWidth) return null;
      const c = canvas.current;
      c.width = 480;
      c.height = Math.round((v.videoHeight / v.videoWidth) * 480);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", quality);
    },
    isLive() {
      return !!stream.current?.getVideoTracks().some((t) => t.readyState === "live");
    },
  }));

  return <video ref={video} className={`cam ${className}`} autoPlay muted playsInline onLoadedData={() => setReady(true)} data-ready={ready} />;
});

export default Webcam;
