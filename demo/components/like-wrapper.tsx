import LikeButton from "./like-button";
import { incrementLikesAction } from "@/app/actions";
import { readLikeCount } from "@/lib/likes";
import { connection } from "next/server";

export default async function LikeWrapper() {
  await connection();

  const initialCount = await readLikeCount();
  if (initialCount === null) {
    return null;
  }

  return (
    <LikeButton initialCount={initialCount} onLike={incrementLikesAction} />
  );
}
