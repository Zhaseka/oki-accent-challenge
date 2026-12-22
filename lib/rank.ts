// Ранги вместо сухой оценки: их хочется показать друзьям.
export const verdictFor = (score: number) =>
  score >= 83
    ? "Почти носитель"
    : score >= 72
      ? "Звучишь как в сериале"
      : score >= 55
        ? "Уверенный турист"
        : score >= 36
          ? "Акцент из 9 класса"
          : "Только разогреваешься";

// Поза кота: с микрофоном, прыгает от радости, смущается.
export type Pose = "mic" | "joy" | "shy";
export const poseFor = (score: number): Pose => (score >= 72 ? "joy" : score >= 55 ? "mic" : "shy");
