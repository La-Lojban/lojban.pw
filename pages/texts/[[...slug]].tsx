import type { GetStaticPaths, GetStaticProps } from "next";
import { StaticRedirect } from "../../components/static-redirect";
import { getStaticPostCatalog } from "../../lib/api";

type Props = { destination: string };
type Params = { slug?: string[] };

export const config = { unstable_runtimeJS: false };

export default function TextsRedirect({ destination }: Props) {
  return <StaticRedirect destination={destination} preserveLocation />;
}

export const getStaticPaths: GetStaticPaths<Params> = async () => {
  const posts = await getStaticPostCatalog();
  const texts = posts.filter(({ slug }) =>
    slug[0] === "en" && slug[1] === "texts" && slug.length > 2
  );
  return {
    paths: [
      { params: { slug: [] } },
      ...texts.map(({ slug }) => ({ params: { slug: slug.slice(2) } })),
    ],
    fallback: false,
  };
};

export const getStaticProps: GetStaticProps<Props, Params> = ({ params }) => {
  const parts = ["en", "texts", ...(params?.slug ?? [])];
  return { props: { destination: `/${parts.map(encodeURIComponent).join("/")}/` } };
};
