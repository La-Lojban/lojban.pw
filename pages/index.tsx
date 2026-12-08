import { StaticRedirect } from "../components/static-redirect";

export const config = { unstable_runtimeJS: false };

export default function RootIndex() {
  return <StaticRedirect destination="/en/welcome/" />;
}
