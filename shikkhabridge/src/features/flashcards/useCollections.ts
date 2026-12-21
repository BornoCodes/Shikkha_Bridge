import { useCallback, useEffect, useState } from "react";
import { api } from "../../shared/api";
import {
  type Card,
  type Collection,
  type CollectionInfo,
  type CollectionSummary,
  type GenerationInput,
  type RevisionStatus,
  summarize,
} from "./flashcards.model";

const endpoint = "/flashcards";
const collectionPath = (id: string) => endpoint + "/" + encodeURIComponent(id);

export function useCollections(token: string) {
  const [collections, setCollections] = useState<CollectionSummary[]>();
  const [active, setActive] = useState<Collection>();
  const [preview, setPreview] = useState<Collection>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(
    () => api<CollectionSummary[]>(endpoint, undefined, token),
    [token],
  );

  useEffect(() => {
    let live = true;
    load()
      .then((result) => {
        if (live) setCollections(result);
      })
      .catch((error: unknown) => {
        if (live)
          setError(
            error instanceof Error
              ? error.message
              : "Collections could not be loaded.",
          );
      });
    return () => {
      live = false;
    };
  }, [load]);

  async function perform(action: string, work: () => Promise<void>) {
    if (busy) return;
    setBusy(action);
    setError("");
    try {
      await work();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "The request failed. Please try again.",
      );
    } finally {
      setBusy("");
    }
  }

  const reload = () =>
    perform("load", async () => setCollections(await load()));

  function store(collection: Collection) {
    setActive(collection);
    setCollections((previous) => [
      summarize(collection),
      ...(previous ?? []).filter((item) => item.id !== collection.id),
    ]);
  }

  const open = (id: string) =>
    perform("open", async () => {
      setActive(await api<Collection>(collectionPath(id), undefined, token));
    });
  const generate = (input: GenerationInput) =>
    perform("generate", async () => {
      setPreview(await api<Collection>(endpoint + "/generate", input, token));
    });
  const save = () =>
    perform("save", async () => {
      if (!preview) return;
      store(
        await api<Collection>(collectionPath(preview.id) + "/save", {}, token),
      );
      setPreview(undefined);
    });
  const rename = (title: string) =>
    perform("rename", async () => {
      if (!active) return;
      const info = await api<CollectionInfo>(
        collectionPath(active.id),
        { title },
        token,
        "PATCH",
      );
      store({ ...active, ...info });
    });
  const remove = () =>
    perform("delete", async () => {
      if (!active) return;
      await api(collectionPath(active.id), undefined, token, "DELETE");
      setCollections((items) => items?.filter((item) => item.id !== active.id));
      setActive(undefined);
    });
  const revise = (
    cardId: string,
    status: Exclude<RevisionStatus, "unreviewed">,
  ) =>
    perform("revise", async () => {
      if (!active) return;
      const updated = await api<Pick<Card, "id" | "status">>(
        collectionPath(active.id) + "/cards/" + encodeURIComponent(cardId),
        { status },
        token,
        "PATCH",
      );
      store({
        ...active,
        cards: active.cards.map((card) =>
          card.id === updated.id ? { ...card, status: updated.status } : card,
        ),
      });
    });

  return {
    collections,
    active,
    preview,
    busy,
    error,
    reload,
    open,
    generate,
    save,
    rename,
    remove,
    revise,
    close: () => {
      setActive(undefined);
      setError("");
    },
    clearPreview: () => {
      setPreview(undefined);
      setError("");
    },
  };
}
