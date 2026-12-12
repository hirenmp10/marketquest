"use client";

import { useEffect, type RefObject } from "react";

export function useTourSpotlight(anchor: string | undefined, spotlight: RefObject<HTMLDivElement | null>, card: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const light = spotlight.current;
    const panel = card.current;
    if (!light || !panel || !anchor) return;
    const main = document.getElementById("main");
    if (!main) return;
    let target: HTMLElement | null = null;
    const positionSpotlight = () => {
      const rect = target?.getBoundingClientRect();
      if (!rect || rect.bottom < 0 || rect.top >= window.innerHeight) {
        light.hidden = true;
        return;
      }
      const left = Math.max(2, rect.left - 5);
      const top = Math.max(2, rect.top - 5);
      const right = Math.min(window.innerWidth - 2, rect.right + 5);
      const bottom = Math.min(window.innerHeight - 2, rect.bottom + 5);
      if (right <= left || bottom <= top) {
        light.hidden = true;
        return;
      }
      light.hidden = false;
      Object.assign(light.style, {
        left: left + "px", top: top + "px",
        width: right - left + "px", height: bottom - top + "px",
      });
      panel.dataset.placement = bottom > window.innerHeight * .58 && top > panel.offsetHeight + 18 ? "top" : "bottom";
    };
    const resize = new ResizeObserver(positionSpotlight);
    const highlight = () => {
      const next = [...document.querySelectorAll<HTMLElement>(`[data-tour-anchor="${anchor}"]`)]
        .find((element) => element.getClientRects().length) ?? main.querySelector<HTMLElement>("h1");
      if (next !== target) {
        resize.disconnect();
        target = next;
        if (target) {
          resize.observe(target);
          const rect = target.getBoundingClientRect();
          if (rect.top < 65 || rect.bottom > window.innerHeight - panel.offsetHeight - 22)
            target.scrollIntoView({ block: "center", behavior: "instant" });
        }
      }
      positionSpotlight();
    };
    const observer = new MutationObserver(highlight);
    observer.observe(main, { subtree: true, childList: true });
    window.addEventListener("scroll", positionSpotlight, true);
    window.addEventListener("resize", positionSpotlight);
    highlight();
    return () => {
      observer.disconnect();
      resize.disconnect();
      window.removeEventListener("scroll", positionSpotlight, true);
      window.removeEventListener("resize", positionSpotlight);
      light.hidden = true;
    };
  }, [anchor, card, spotlight]);

}
