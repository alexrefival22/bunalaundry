"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function ServiceCarousel({ children }: { children: ReactNode[] }) {
  const ref = useRef<HTMLUListElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const columnWidth = element.firstElementChild?.getBoundingClientRect().width ?? element.clientWidth;
      const columns = Math.max(1, Math.round((element.clientWidth + 16) / (columnWidth + 16)));
      const count = Math.ceil(children.length / (columns * 2));
      setPages(count);
      setPage(element.scrollLeft >= element.scrollWidth - element.clientWidth - 2
        ? Math.max(0, count - 1)
        : Math.round(element.scrollLeft / (element.clientWidth + 16)));
    };
    const observer = new ResizeObserver(update);
    observer.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    update();
    return () => { observer.disconnect(); element.removeEventListener("scroll", update); };
  }, [children.length]);
  const go = (target: number) => {
    const element = ref.current;
    if (!element) return;
    element.scrollTo({ left: Math.max(0, Math.min(pages - 1, target)) * (element.clientWidth + 16),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className="mt-8" role="region" aria-roledescription="carousel" aria-label="Pilihan layanan">
      <ul ref={ref} id="service-slides" className="service-carousel" tabIndex={0}
        aria-label="Geser untuk melihat layanan lainnya"
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
            event.preventDefault();
            go(event.key === "Home" ? 0 : event.key === "End" ? pages - 1 : page + (event.key === "ArrowRight" ? 1 : -1));
          }
        }}>{children}</ul>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button type="button" className="btn btn-secondary btn-sm" aria-label="Layanan sebelumnya" aria-controls="service-slides" disabled={page === 0} onClick={() => go(page - 1)}><ChevronLeft size={18} /></button>
        <div className="flex max-w-[60%] gap-1 overflow-x-auto" aria-label="Halaman layanan">
          {Array.from({ length: pages }, (_, index) => <button type="button" key={index} aria-label={`Halaman layanan ${index + 1}`} aria-current={page === index ? "page" : undefined}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" onClick={() => go(index)}>
            <span className={`h-2 rounded-full ${page === index ? "w-6 bg-current" : "w-2 bg-current opacity-30"}`} />
          </button>)}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" aria-label="Layanan berikutnya" aria-controls="service-slides" disabled={page >= pages - 1} onClick={() => go(page + 1)}><ChevronRight size={18} /></button>
        <span className="sr-only" aria-live="polite">Halaman {page + 1} dari {pages}</span>
      </div>
    </div>
  );
}
