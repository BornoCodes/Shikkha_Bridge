import { useState } from "react";
import type { Props } from "../../app/page-props";
import { reviewErrors } from "./review.model";

export function useFlashcardsController({
  state,
  catalog,
}: Pick<Props, "state" | "catalog">) {
  const errors = reviewErrors(state, catalog).map((item) => item.question);
  const [index, setIndex] = useState(0),
    [flipped, setFlipped] = useState(false);
  const card = errors[index % errors.length];

  return {
    errors,
    index,
    setIndex,
    flipped,
    setFlipped,
    card,
  };
}
