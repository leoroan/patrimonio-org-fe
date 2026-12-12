import { useEffect, useRef, useState } from "react";

/**
 * Scrolls smoothly to the referenced element, optionally focuses it, and
 * exposes a temporary highlight flag whenever `trigger` becomes truthy or changes.
 */
export function useAutoFocusSection(trigger, options = {}) {
  const { block = "nearest", highlightMs = 1200, focus = true } = options;
  const ref = useRef(null);
  const [isHighlighted, setIsHighlighted] = useState(false);

  useEffect(() => {
    if (!trigger) {
      return undefined;
    }

    let timeoutId;
    const frameId = requestAnimationFrame(() => {
      const node = ref.current;
      if (!node) return;

      node.scrollIntoView({ behavior: "smooth", block });
      if (focus && typeof node.focus === "function") {
        node.focus({ preventScroll: true });
      }

      setIsHighlighted(true);
      timeoutId = setTimeout(() => {
        setIsHighlighted(false);
      }, highlightMs);
    });

    return () => {
      cancelAnimationFrame(frameId);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [trigger, block, highlightMs, focus]);

  return { ref, isHighlighted: Boolean(trigger) && isHighlighted };
}

export default useAutoFocusSection;
