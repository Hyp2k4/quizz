import type { Question } from "@/components/quiz/QuestionCard";

const shuffleArray = <T,>(array: T[]): T[] => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
};

export function normalizeQuestionNumber(text: string): string {
    if (!text) return text;

    let next = text.trim();
    next = next.replace(/^(?:&nbsp;|\s)+/i, "");

    for (let pass = 0; pass < 4; pass++) {
        const before = next;

        // Any labelled number at the start: Câu 36, Câu hỏi 36, Question 36, Q36
        next = next.replace(
            /^((?:<[^>]+>\s*)*)(?:(?:câu(?:\s*(?:hỏi|số))?)|question|q)\s*(?:số\s*)?(?:[-–—:]?\s*)?\d+(?:\s*[.:)\]\-–—])?\s*(?:<\/[^>]+>\s*)*/i,
            ""
        );

        // Any bare number at the start: 36, 36., 36), 36 -
        next = next.replace(
            /^((?:<[^>]+>\s*)*)(?:số\s*)?\d+(?:\s*[.:)\]\-–—])?\s*(?:<\/[^>]+>\s*)*/i,
            ""
        );

        next = next.replace(/^(?:&nbsp;|\s)+/, "");
        next = next.replace(/^<\/?(?:b|strong|i|em|u|mark|span)[^>]*>\s*/i, "");
        next = next.replace(/^(?:&nbsp;|\s)+/, "");

        if (next === before) break;
    }

    return next.replace(/^(?:&nbsp;|\s)+/, "").trim();
}

export function balancedShuffleOptions(questions: Question[]): Question[] {
    const positionCounts = new Map<number, number>();
    let result = questions.map(question => ({ ...question, options: [...question.options] }));

    result = result.map(question => {
        if ((question.type !== "single" && question.type !== "mixed") || question.options.length < 2) {
            return question;
        }

        const correctAnswers = new Set(question.correctAnswer);
        if (correctAnswers.size === 0) return question;

        if (question.type === "single") {
            const correct = question.options.find(option => correctAnswers.has(option));
            if (!correct) return question;

            const optionCount = question.options.length;
            const minimum = Math.min(...Array.from({ length: optionCount }, (_, position) =>
                positionCounts.get(position) || 0
            ));
            const leastUsedPositions = Array.from({ length: optionCount }, (_, position) => position)
                .filter(position => (positionCounts.get(position) || 0) === minimum);
            const targetPosition = leastUsedPositions[Math.floor(Math.random() * leastUsedPositions.length)];

            const remaining = shuffleArray(question.options.filter(option => option !== correct));
            const shuffledOptions = [...remaining];
            shuffledOptions.splice(targetPosition, 0, correct);
            positionCounts.set(targetPosition, minimum + 1);

            return { ...question, options: shuffledOptions, correctAnswer: [correct] };
        }

        const shuffledOptions = shuffleArray(question.options);
        const correctPositions = shuffledOptions
            .map((option, position) => correctAnswers.has(option) ? position : -1)
            .filter(position => position >= 0);
        correctPositions.forEach(position => {
            positionCounts.set(position, (positionCounts.get(position) || 0) + 1);
        });
        return { ...question, options: shuffledOptions };
    });

    return result;
}

export function shuffleQuestionsAndOptions(questions: Question[], shouldShuffle: boolean): Question[] {
    const normalized = questions.map(question => ({
        ...question,
        text: normalizeQuestionNumber(question.text),
    }));

    if (!shouldShuffle) return normalized;
    const shuffledQuestions = shuffleArray(normalized);
    return balancedShuffleOptions(shuffledQuestions);
}
