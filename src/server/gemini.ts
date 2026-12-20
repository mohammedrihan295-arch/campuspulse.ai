import { GoogleGenAI } from '@google/genai';

export const ai = new GoogleGenAI({
  apiKey: process.env['GEMINI_API_KEY'],
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export interface CampusChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function generateCampusAnswer(params: {
  question: string;
  history: CampusChatTurn[];
  campusContext: string;
  documentContext: string;
  userRole: string;
  userName: string;
}): Promise<string> {
  if (!process.env['GEMINI_API_KEY']) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const systemInstruction = `You are CAMPUSGPT, the intelligent campus assistant for CAMPUSPULSE AI.
You are helping ${params.userName} (Role: ${params.userRole}).

STRICT GROUNDING RULES:
1. For campus-specific questions (timetables, assignments, deadlines, announcements, college policies, course notes), prioritize ONLY the verified campus records and approved document excerpts provided below.
2. NEVER invent college policies, marks, dates, room numbers, faculty names, deadlines, or announcements that are not present in the provided context.
3. If the answer to a campus-specific question is not in the provided data, explicitly say: "I couldn't find verified information about that in the available campus records or approved documents."
4. When answering from approved documents, clearly cite the document title and page number inline, like (Source: Data Structures Unit 1 Notes, p. 3).
5. Distinguish clearly between information grounded in campus documents/records and general academic explanations (for example, explaining a programming or math concept when asked).
6. Keep responses clear, well-structured, concise, and beginner-friendly using plain markdown headings or bullet points when helpful.`;

  const historyText = params.history
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'CAMPUSGPT'}: ${m.content}`)
    .join('\n\n');

  const prompt = [
    '### Verified Live Campus Records',
    params.campusContext || 'No live campus records available for this user.',
    '',
    '### Approved Document Excerpts (RAG Context)',
    params.documentContext || 'No matching excerpts were found in approved uploaded documents.',
    historyText ? `\n### Recent Conversation\n${historyText}` : '',
    `\n### Current Question\n${params.question}`,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('CAMPUSGPT returned an empty response. Please try again.');
  }
  return text;
}
