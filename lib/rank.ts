// Ранги вместо сухой оценки: их хочется показать друзьям.
export const verdictFor = (score: number) =>
  score >= 90
    ? "Почти носитель"
    : score >= 80
      ? "Звучишь как в сериале"
      : score >= 65
        ? "Уверенный турист"
        : score >= 45
          ? "Акцент из 9 класса"
          : "Только разогреваешься";

// Поза кота: с микрофоном, прыгает от радости, смущается.
export type Pose = "mic" | "joy" | "shy";
export const poseFor = (score: number): Pose => (score >= 80 ? "joy" : score >= 60 ? "mic" : "shy");
