export const bundledLessons = [
  {
    id: "algebra",
    title: "Linear Equations",
    subject: "Mathematics",
    teacher: "Ms. Farhana Islam",
    minutes: 24,
    color: "mint",
    segments: [
      {
        title: "Understanding variables",
        transcript:
          "A variable is a symbol that stands for an unknown number. An equation states that two expressions are equal. A solution makes both sides of an equation equal.",
        video: "/lesson-media/segment-1.mp4",
        questions: [
          {
            prompt: "What does a variable represent in an algebraic expression?",
            options: [
              "A symbol standing for an unknown number",
              "A fixed constant that never changes",
              "The final answer to every word problem",
              "An arithmetic operator like addition",
            ],
            correct: 0,
            explanation:
              "A variable (such as x or y) is a symbol used to represent an unknown numerical value.",
            timestamp: 0,
          },
          {
            prompt: "What makes a mathematical statement an equation?",
            options: [
              "It contains at least three numbers",
              "It states that two expressions are equal",
              "It always has a negative sign",
              "It cannot contain any variables",
            ],
            correct: 1,
            explanation:
              "An equation uses an equals sign (=) to assert that two expressions have the same value.",
            timestamp: 6,
          },
          {
            prompt: "When is a number considered a solution to an equation?",
            options: [
              "When it is larger than the right-hand side",
              "When it removes the equals sign",
              "When substituting it makes both sides equal",
              "When it is an even integer",
            ],
            correct: 2,
            explanation:
              "A solution is any value of the variable that makes both sides of the equation balance equally.",
            timestamp: 12,
          },
          {
            prompt:
              "In the equation x + 5 = 12, which value is the true solution?",
            options: ["x = 17", "x = 5", "x = 6", "x = 7"],
            correct: 3,
            explanation:
              "Substituting x = 7 gives 7 + 5 = 12, making both sides equal.",
            timestamp: 16,
          },
        ],
      },
      {
        title: "Solving one-step equations",
        transcript:
          "Solve an equation by isolating the variable. Use inverse operations such as subtraction to undo addition. Apply the same operation to both sides to keep the equation balanced.",
        video: "/lesson-media/segment-2.mp4",
        questions: [
          {
            prompt: "What is the primary goal when solving a one-step equation?",
            options: [
              "Multiplying every term by zero",
              "Isolating the variable on one side",
              "Combining the variable with the equals sign",
              "Converting all numbers into decimals",
            ],
            correct: 1,
            explanation:
              "Solving an equation means isolating the variable so you can read its exact value.",
            timestamp: 0,
          },
          {
            prompt:
              "Which inverse operation undoes addition in an equation like x + 9 = 20?",
            options: [
              "Addition",
              "Multiplication",
              "Subtraction",
              "Squaring",
            ],
            correct: 2,
            explanation:
              "Subtraction is the inverse operation of addition, so subtracting 9 isolates x.",
            timestamp: 5,
          },
          {
            prompt:
              "Why must you apply the same operation to both sides of an equation?",
            options: [
              "To keep both sides balanced and equal",
              "To make the numbers larger",
              "To eliminate the variable completely",
              "Because equations can only use even numbers",
            ],
            correct: 0,
            explanation:
              "Equality is only preserved when identical operations are applied to both sides.",
            timestamp: 11,
          },
          {
            prompt: "Solve the one-step equation: y - 6 = 15.",
            options: ["y = 9", "y = 21", "y = 11", "y = 90"],
            correct: 1,
            explanation:
              "Add 6 to both sides (the inverse of subtracting 6) to get y = 15 + 6 = 21.",
            timestamp: 15,
          },
        ],
      },
      {
        title: "Solving two-step equations",
        transcript:
          "In 2x + 3 = 11, subtract 3 from both sides to get 2x = 8. Divide both sides by 2 to find x = 4. Check the solution by substituting it into the original equation.",
        video: "/lesson-media/segment-3.mp4",
        questions: [
          {
            prompt: "What should you do first to solve 2x + 3 = 11?",
            options: [
              "Divide by 3",
              "Subtract 3 from both sides",
              "Add 11 to both sides",
              "Multiply by 2",
            ],
            correct: 1,
            explanation: "Subtracting 3 undoes the addition and leaves 2x = 8.",
            timestamp: 0,
          },
          {
            prompt: "What is x when 2x + 3 = 11?",
            options: ["8", "5", "4", "7"],
            correct: 2,
            explanation: "After subtracting 3, divide 8 by 2 to get x = 4.",
            timestamp: 9,
          },
          {
            prompt: "What operation undoes multiplication by 2?",
            options: [
              "Division by 2",
              "Addition by 2",
              "Subtraction by 2",
              "Squaring",
            ],
            correct: 0,
            explanation: "Division and multiplication are inverse operations.",
            timestamp: 9,
          },
          {
            prompt: "How can you check the solution?",
            options: [
              "Remove x",
              "Round the number",
              "Ignore the right side",
              "Substitute x into the original equation",
            ],
            correct: 3,
            explanation:
              "Substitution verifies that both sides have equal values.",
            timestamp: 15,
          },
        ],
      },
      {
        title: "Working with word problems",
        transcript:
          "Identify the unknown quantity in the problem and assign it a variable. Translate the relationships in the problem into an equation. Solve the equation and check whether the result fits the original context.",
        video: "/lesson-media/segment-4.mp4",
        questions: [
          {
            prompt:
              "What is the very first step when solving an algebra word problem?",
            options: [
              "Guess a random answer and test it",
              "Identify the unknown quantity and assign it a variable",
              "Divide all numbers in the story by 2",
              "Skip reading the units in the problem",
            ],
            correct: 1,
            explanation:
              "Defining a clear variable for the unknown quantity anchors your equation.",
            timestamp: 0,
          },
          {
            prompt:
              "After defining your variable, how do you build the equation?",
            options: [
              "Add every number mentioned in the prompt",
              "Write down only the final question mark",
              "Translate the relationships described in the problem into math symbols",
              "Replace the variable with 10 automatically",
            ],
            correct: 2,
            explanation:
              "Word phrases like 'more than', 'twice', or 'total' map directly to mathematical operations.",
            timestamp: 6,
          },
          {
            prompt:
              "Why should you check your solution against the original word-problem context?",
            options: [
              "To make sure the value is realistic and answers what was actually asked",
              "Because algebra always produces wrong answers",
              "To convert the variable into a different letter",
              "To remove the equation from your notes",
            ],
            correct: 0,
            explanation:
              "Checking context ensures your answer makes real-world sense (e.g., positive length or count).",
            timestamp: 12,
          },
          {
            prompt:
              "Rafi buys 3 notebooks and a ৳20 pen for ৳140 total. Which equation models the cost n of one notebook?",
            options: [
              "3n - 20 = 140",
              "20n + 3 = 140",
              "3n + 140 = 20",
              "3n + 20 = 140",
            ],
            correct: 3,
            explanation:
              "Three notebooks cost 3n, plus the ৳20 pen equals ৳140: 3n + 20 = 140.",
            timestamp: 16,
          },
        ],
      },
    ],
  },
  {
    id: "biology",
    title: "Photosynthesis",
    subject: "Science",
    teacher: "Mr. Tanvir Rahman",
    minutes: 32,
    color: "peach",
    segments: [
      {
        title: "How plants make food",
        transcript:
          "Photosynthesis uses light energy to turn water and carbon dioxide into glucose and oxygen. Chlorophyll absorbs light in the chloroplasts. Stomata allow gases to move between the leaf and the air.",
        video: "/lesson-media/segment-5.mp4",
        questions: [
          {
            prompt:
              "Which two raw materials do plants combine during photosynthesis?",
            options: [
              "Glucose and oxygen",
              "Water and carbon dioxide",
              "Starch and nitrogen",
              "Oxygen and soil minerals",
            ],
            correct: 1,
            explanation:
              "Plants use light energy to convert water and carbon dioxide into glucose and oxygen.",
            timestamp: 0,
          },
          {
            prompt: "What is the role of chlorophyll inside chloroplasts?",
            options: [
              "Transporting water from the roots",
              "Absorbing light energy for photosynthesis",
              "Breaking down glucose into carbon dioxide",
              "Sealing the leaf surface against sunlight",
            ],
            correct: 1,
            explanation:
              "Chlorophyll is the green pigment in chloroplasts that captures sunlight energy.",
            timestamp: 6,
          },
          {
            prompt:
              "Which tiny leaf structures allow gases to move between the leaf and the air?",
            options: ["Roots", "Stomata", "Xylem tubes", "Petals"],
            correct: 1,
            explanation:
              "Stomata are microscopic pores on leaves that regulate CO2 intake and O2 release.",
            timestamp: 12,
          },
          {
            prompt: "What are the two main products created by photosynthesis?",
            options: [
              "Water and carbon dioxide",
              "Nitrogen and chlorophyll",
              "Glucose and oxygen",
              "Heat and soil",
            ],
            correct: 2,
            explanation:
              "Photosynthesis yields glucose (chemical food energy) and releases oxygen.",
            timestamp: 16,
          },
        ],
      },
      {
        title: "What affects photosynthesis?",
        transcript:
          "Light intensity, temperature and carbon dioxide affect the rate of photosynthesis. A limiting factor slows down the process even when the other factors are abundant. Plants use glucose for growth and store some of it as starch.",
        video: "/lesson-media/segment-6.mp4",
        questions: [
          {
            prompt:
              "Which three environmental factors control the rate of photosynthesis?",
            options: [
              "Light intensity, temperature, and carbon dioxide concentration",
              "Wind speed, leaf color, and moon phase",
              "Soil pH, gravity, and nitrogen gas",
              "Sound waves, humidity, and petal size",
            ],
            correct: 0,
            explanation:
              "Light intensity, temperature, and CO2 availability directly govern photosynthetic speed.",
            timestamp: 0,
          },
          {
            prompt: "What is a 'limiting factor' in photosynthesis?",
            options: [
              "A nutrient that doubles plant height overnight",
              "A factor in short supply that slows down the rate even when others are abundant",
              "An organelle that blocks chlorophyll",
              "The amount of oxygen released at midnight",
            ],
            correct: 1,
            explanation:
              "Whichever required factor is scarcest caps the overall reaction speed.",
            timestamp: 6,
          },
          {
            prompt: "How do plants store excess glucose for later use?",
            options: [
              "As carbon dioxide bubbles",
              "As liquid oxygen",
              "As starch",
              "As chlorophyll pigment",
            ],
            correct: 2,
            explanation:
              "Plants use some glucose immediately for growth and convert surplus glucose into insoluble starch.",
            timestamp: 13,
          },
          {
            prompt:
              "If a plant has plenty of light and warmth but very little CO2, what happens to its photosynthesis rate?",
            options: [
              "It speeds up infinitely",
              "It stays limited by the low CO2 level",
              "It stops needing water",
              "It converts oxygen into sunlight",
            ],
            correct: 1,
            explanation:
              "Carbon dioxide acts as the limiting factor, holding back the photosynthesis rate.",
            timestamp: 16,
          },
        ],
      },
      {
        title: "Explaining the oxygen cycle",
        transcript:
          "Photosynthesis releases oxygen while removing carbon dioxide from the air. Respiration uses oxygen and releases carbon dioxide. These processes help cycle gases through living systems.",
        video: "/lesson-media/segment-7.mp4",
        questions: [
          {
            prompt:
              "How does photosynthesis affect the levels of atmospheric gases?",
            options: [
              "It releases oxygen and removes carbon dioxide",
              "It removes oxygen and releases carbon dioxide",
              "It removes both oxygen and nitrogen",
              "It has no effect on atmospheric gases",
            ],
            correct: 0,
            explanation:
              "Photosynthesis takes in CO2 from the air and releases O2 as a byproduct.",
            timestamp: 0,
          },
          {
            prompt:
              "Which biological process uses oxygen and releases carbon dioxide?",
            options: [
              "Transpiration",
              "Respiration",
              "Pollination",
              "Germination only",
            ],
            correct: 1,
            explanation:
              "Cellular respiration breaks down glucose using oxygen and releases carbon dioxide.",
            timestamp: 6,
          },
          {
            prompt:
              "How are photosynthesis and respiration related in ecosystems?",
            options: [
              "They are completely unrelated reactions",
              "They both only consume oxygen",
              "They form a complementary cycle that recycles oxygen and carbon dioxide",
              "Respiration happens only in rocks while photosynthesis happens in animals",
            ],
            correct: 2,
            explanation:
              "The outputs of photosynthesis feed respiration, and the CO2 from respiration feeds photosynthesis.",
            timestamp: 12,
          },
          {
            prompt:
              "Why are forests and green plants essential for maintaining Earth's breathable air?",
            options: [
              "They continuously replenish oxygen while absorbing excess CO2",
              "They convert oxygen into solid starch",
              "They block all cellular respiration",
              "They prevent gases from moving through stomata",
            ],
            correct: 0,
            explanation:
              "Photosynthetic organisms continuously produce oxygen and draw down atmospheric CO2.",
            timestamp: 16,
          },
        ],
      },
    ],
  },
  {
    id: "english",
    title: "Writing with Purpose",
    subject: "English",
    teacher: "Ms. Sadia Noor",
    minutes: 18,
    color: "lilac",
    segments: [
      {
        title: "Know your audience",
        transcript:
          "An audience is the intended reader of a piece of writing. Purpose shapes the choices a writer makes about tone and structure. Evidence supports the claims that a writer asks readers to accept.",
        video: "/lesson-media/segment-8.mp4",
        questions: [
          {
            prompt: "What does the term 'audience' mean in writing?",
            options: [
              "The intended reader of a piece of writing",
              "The total number of pages in a book",
              "The font size chosen by the publisher",
              "A list of difficult vocabulary words",
            ],
            correct: 0,
            explanation:
              "Your audience is the specific group of readers you are writing to communicate with.",
            timestamp: 0,
          },
          {
            prompt:
              "Which two writing decisions are directly shaped by your purpose?",
            options: [
              "Page margins and ink color",
              "Tone and structure",
              "Book price and cover art",
              "Title length and alphabetical order",
            ],
            correct: 1,
            explanation:
              "Whether you aim to inform, persuade, or entertain determines your tone and essay structure.",
            timestamp: 6,
          },
          {
            prompt: "Why does a persuasive writer include evidence?",
            options: [
              "To make paragraphs longer without adding meaning",
              "To distract the reader from the main claim",
              "To support the claims readers are asked to accept",
              "To avoid choosing an audience",
            ],
            correct: 2,
            explanation:
              "Concrete evidence gives readers verifiable reasons to trust and accept your claim.",
            timestamp: 11,
          },
          {
            prompt:
              "If you are writing a formal proposal to your school principal, what tone best fits the audience?",
            options: [
              "Casual slang and abbreviations",
              "Respectful, clear, and well-evidenced",
              "Sarcastic and exaggerated",
              "Unstructured stream of consciousness",
            ],
            correct: 1,
            explanation:
              "Matching tone to an institutional audience requires clarity, respect, and supporting facts.",
            timestamp: 15,
          },
        ],
      },
      {
        title: "Structure your argument",
        transcript:
          "A topic sentence introduces the main idea of a paragraph. Supporting evidence backs up that idea. An explanation connects the evidence to the main argument.",
        video: "/lesson-media/segment-9.mp4",
        questions: [
          {
            prompt: "What is the job of a topic sentence in a paragraph?",
            options: [
              "To introduce the main idea of the paragraph",
              "To list unrelated quotes at the end",
              "To summarize the entire textbook",
              "To replace the conclusion of the essay",
            ],
            correct: 0,
            explanation:
              "A strong topic sentence announces the single central point that the paragraph will develop.",
            timestamp: 0,
          },
          {
            prompt: "What follows the topic sentence to back up your claim?",
            options: [
              "A blank line",
              "Supporting evidence such as facts, data, or examples",
              "A completely different thesis",
              "Unrelated personal greetings",
            ],
            correct: 1,
            explanation:
              "Supporting evidence proves that the point introduced by your topic sentence is credible.",
            timestamp: 6,
          },
          {
            prompt:
              "Why is an explanation needed after presenting evidence in a paragraph?",
            options: [
              "To repeat the exact same quote word for word",
              "To change the essay's subject mid-paragraph",
              "To connect the evidence explicitly back to the main argument",
              "To shorten the paragraph to one line",
            ],
            correct: 2,
            explanation:
              "Analysis/explanation shows the reader *how* and *why* the evidence proves your argument.",
            timestamp: 11,
          },
          {
            prompt:
              "Which paragraph sequence represents the strongest argumentative structure?",
            options: [
              "Explanation → Random Quote → Unrelated Ending",
              "Topic Sentence → Supporting Evidence → Connecting Explanation",
              "Conclusion → Question → Blank Space",
              "Evidence Only → No Topic Sentence",
            ],
            correct: 1,
            explanation:
              "Claim (topic sentence), proof (evidence), and warrant (explanation) create a cohesive argument.",
            timestamp: 15,
          },
        ],
      },
    ],
  },
];
