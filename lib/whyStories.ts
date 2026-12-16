export const whyStories = {
  friday: {
    key: "editorial_story:oa-friday",
    pictures: [
      ["/why/friday.webp", "Лена с дочкой собирают оранжевого змея над бухтой"],
      ["/why/evening.webp", "На закате змей взлетает над садом"]
    ]
  },
  garden: {
    key: "editorial_story:oa-garden",
    pictures: [
      ["/why/garden.webp", "Курьер у апельсинового дерева в общем саду"],
      ["/why/workshop.webp", "Спустя десять лет в мастерской под деревьями"]
    ]
  }
} as const;

export function whyStory(key: string | null | undefined) {
  return Object.values(whyStories).find((story) => story.key === key);
}

export function nextMorning(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
}

export function followupKey(userId: string, storyKey: string) {
  return "oa:next-step:" + userId + ":" + storyKey;
}
