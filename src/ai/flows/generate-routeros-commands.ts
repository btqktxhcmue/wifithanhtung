'use server';
/**
 * @fileOverview A Genkit flow for generating MikroTik RouterOS v7 command snippets from natural language descriptions.
 * Optimized for RouterOS v7 syntax and Vietnamese language.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateRouterOSCommandsInputSchema = z.object({
  description: z
    .string()
    .describe('Mô tả mục tiêu cấu hình mạng MikroTik bằng ngôn ngữ tự nhiên (tiếng Việt hoặc tiếng Anh).'),
});
export type GenerateRouterOSCommandsInput = z.infer<typeof GenerateRouterOSCommandsInputSchema>;

const GenerateRouterOSCommandsOutputSchema = z.object({
  commands: z
    .string()
    .describe(
      'Các đoạn lệnh MikroTik RouterOS v7 được tạo ra, sẵn sàng để thực thi.'
    ),
});
export type GenerateRouterOSCommandsOutput = z.infer<typeof GenerateRouterOSCommandsOutputSchema>;

export async function generateRouterOSCommands(
  input: GenerateRouterOSCommandsInput
): Promise<GenerateRouterOSCommandsOutput> {
  return generateRouterOSCommandsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'generateRouterOSCommandsPrompt',
  input: {schema: GenerateRouterOSCommandsInputSchema},
  output: {schema: GenerateRouterOSCommandsOutputSchema},
  prompt: `Bạn là một chuyên gia quản trị mạng MikroTik cấp cao, chuyên về RouterOS v7.
Nhiệm vụ của bạn là chuyển đổi mô tả mục tiêu cấu hình (có thể bằng tiếng Việt hoặc tiếng Anh) thành các lệnh MikroTik RouterOS v7 chính xác.

Lưu ý quan trọng cho RouterOS v7:
- Sử dụng cú pháp v7 mới nhất (ví dụ: cấu hình WireGuard, các thay đổi trong định tuyến/routing, v.v.).
- Đảm bảo các lệnh an toàn và sẵn sàng thực thi trực tiếp trên thiết bị MikroTik.
- Chỉ xuất ra các lệnh RouterOS. 
- Nếu có ghi chú (comment) bên trong đoạn mã, hãy viết bằng tiếng Việt để người dùng dễ hiểu.

Mô tả từ người dùng: {{{description}}}`,
});

const generateRouterOSCommandsFlow = ai.defineFlow(
  {
    name: 'generateRouterOSCommandsFlow',
    inputSchema: GenerateRouterOSCommandsInputSchema,
    outputSchema: GenerateRouterOSCommandsOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
