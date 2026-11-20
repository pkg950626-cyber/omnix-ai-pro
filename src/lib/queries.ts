import { queryOptions } from "@tanstack/react-query";
import { getPublicSite } from "./public.functions";

export const publicSiteQuery = queryOptions({
  queryKey: ["public-site"],
  queryFn: () => getPublicSite(),
  staleTime: 60_000,
});
