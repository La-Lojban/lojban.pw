/**
 * SFC-style layout (dependency order: styles → markup → script):
 *   STYLES — Tailwind fragments
 *   MARKUP — presentational pieces
 *   SCRIPT — data + composition
 */
import { memo, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { footer, type FooterBrandId } from "../config/config";
import { BrandIcon } from "./brand-icon";
import { footerBrandIcon } from "./footer-icons";

// -----------------------------------------------------------------------------
// STYLES
// -----------------------------------------------------------------------------
const tw = {
  root: "justify-center text-center p-4 print:hidden",
  velsku: "noselect",
  list: "flex flex-row",
  networkLi:
    "px-2 cursor:pointer hover:text-white transition duration-300",
  icon: "w-4 mt-1",
} as const;

// -----------------------------------------------------------------------------
// MARKUP
// -----------------------------------------------------------------------------
function FooterNetworkLink({
  name,
  href,
  brandId,
}: {
  name: string;
  href: string;
  brandId: FooterBrandId;
}) {
  const icon = footerBrandIcon[brandId];
  return (
    <li className={tw.networkLi}>
      <Link href={href} aria-label={name}>
        <BrandIcon className={tw.icon} icon={icon} />
      </Link>
    </li>
  );
}

type ChatMessage = { author: string; chunk: string };

function LiveChatLink() {
  const link = useRef<HTMLAnchorElement>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const target = link.current;
    if (!target) return;

    let disposed = false;
    let socket: import("socket.io-client").Socket | undefined;
    const showMessage = (item: ChatMessage) => {
      if (typeof item?.author !== "string" || typeof item.chunk !== "string") return;
      const text = item.chunk.replace(/<br\s*\/?>/gi, " ").trimEnd();
      setMessage(`${item.author}: ${text}`);
    };
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void import("socket.io-client")
        .then(({ io }) => {
          if (disposed) return;
          socket = io("wss://jbotcan.org:9091", {
            transports: ["polling", "websocket"],
          });
          socket.on("sentFrom", (event: { data: ChatMessage }) => showMessage(event?.data));
          socket.on("history", (history: ChatMessage[]) => {
            if (Array.isArray(history) && history.length) showMessage(history[history.length - 1]);
          });
        })
        .catch(console.warn);
    });
    observer.observe(target);

    return () => {
      disposed = true;
      observer.disconnect();
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, []);

  return (
    <li className="min-w-0">
      <a
        ref={link}
        id="velsku_sebenji"
        href="https://discord.gg/4KhzRzpmVr"
        target="_blank"
        rel="noopener noreferrer"
        className="block truncate"
      >
        {message ? <span className="velsku_pamei">{message}</span> : "Live chat"}
      </a>
    </li>
  );
}

// -----------------------------------------------------------------------------
// SCRIPT
// -----------------------------------------------------------------------------
function Footer() {
  return (
    <footer className={tw.root}>
      <div id="velsku" className={tw.velsku}>
        <ul className={tw.list}>
          {footer.map((network) => (
            <FooterNetworkLink
              key={network.name}
              name={network.name}
              href={network.link || ""}
              brandId={network.icon}
            />
          ))}
          <LiveChatLink />
        </ul>
      </div>
    </footer>
  );
}

export default memo(Footer);
