import { forwardRef } from "react";
import { navigate } from "../router";

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; prefetch?: boolean; scroll?: boolean };

/** Vorschau: Seitenwechsel ohne Neuladen, die Adresse merkt sich die Seite als #name */
const Link = forwardRef<HTMLAnchorElement, Props>(function Link(props, ref) {
  const { href, onClick, ...rest } = props;
  delete rest.prefetch; // nur für Next.js gedacht, kein HTML-Attribut
  delete rest.scroll;
  return (
    <a
      ref={ref}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    />
  );
});
export default Link;
