/**
 * SFC-style layout (dependency order: styles → markup → script):
 *   STYLES — Tailwind fragments
 *   MARKUP — presentational pieces
 *   SCRIPT — data + composition
 */
import { AppProps } from "next/app";
import "../styles/index.css";
import {
  RouteProgressProvider,
  type RouteProgressOptions,
} from "../lib/slimprogress";
import { closeXicon } from "../lib/buttons";
const routeProgressOptions: Partial<RouteProgressOptions> = {
  minimum: 0.3,
  easing: "ease",
  speed: 800,
};

export default function MyApp({ Component, pageProps }: AppProps) {
  const page = <Component {...pageProps} />;

  if (process.env.NODE_ENV === "development") {
    return page;
  }

  return (
    <RouteProgressProvider
      options={routeProgressOptions}
      onRouteChangeComplete={() => {
        closeXicon();
        window.dispatchEvent(new Event("popstate"));
      }}
    >
      {page}
    </RouteProgressProvider>
  );
}
