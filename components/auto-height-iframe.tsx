import { useCallback, useEffect, useRef, type IframeHTMLAttributes, type SyntheticEvent } from "react";

/** Resize opted-in same-origin frames as their content changes. */
export function AutoHeightIframe(props: IframeHTMLAttributes<HTMLIFrameElement>) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const observer = useRef<ResizeObserver | null>(null);

  const observeFrame = useCallback((frame: HTMLIFrameElement) => {
    observer.current?.disconnect();
    try {
      const body = frame.contentDocument?.body;
      if (!body) return;
      const resize = () => {
        const style = getComputedStyle(frame);
        const border = style.boxSizing === "border-box"
          ? (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0)
          : 0;
        // A small allowance avoids fractional-pixel rounding creating a scrollbar.
        frame.style.height = `${Math.ceil(body.getBoundingClientRect().height + border) + 2}px`;
      };
      resize();
      if (typeof ResizeObserver !== "undefined") {
        observer.current = new ResizeObserver(resize);
        observer.current.observe(body);
      }
    } catch {
      // Cross-origin frames cannot be measured; retain their declared height.
    }
  }, []);

  useEffect(() => {
    // An eager browser may load an iframe before React hydrates it.
    if (frameRef.current?.contentDocument?.readyState === "complete") {
      observeFrame(frameRef.current);
    }
    return () => observer.current?.disconnect();
  }, [observeFrame]);

  const handleLoad = useCallback((event: SyntheticEvent<HTMLIFrameElement>) => {
    observeFrame(event.currentTarget);
    props.onLoad?.(event);
  }, [observeFrame, props.onLoad]);

  return <iframe {...props} ref={frameRef} onLoad={handleLoad} />;
}
