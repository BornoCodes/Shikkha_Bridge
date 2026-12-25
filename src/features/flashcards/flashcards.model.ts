export type RevisionStatus = "unreviewed" | "known" | "review";

export type Card = {
  id: string;
  front: string;
  back: string;
  status: RevisionStatus;
};

export type CollectionInfo = {
  id: string;
  title: string;
  lessonId: string;
  lessonTitle: string;
  course: string;
  segment: number | null;
  segmentTitle: string | null;
  updatedAt: string;
};

export type Collection = CollectionInfo & { cards: Card[] };
export type CollectionSummary = CollectionInfo & {
  total: number;
  known: number;
  review: number;
};
export type GenerationInput = {
  title: string;
  lessonId: string;
  segment: number | null;
  count: number;
};

export function summarize({
  cards,
  ...collection
}: Collection): CollectionSummary {
  return {
    ...collection,
    total: cards.length,
    known: cards.filter((card) => card.status === "known").length,
    review: cards.filter((card) => card.status === "review").length,
  };
}

export function shuffled(ids: string[]) {
  const order = [...ids];
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [order[index], order[other]] = [order[other], order[index]];
  }
  return order;
}
