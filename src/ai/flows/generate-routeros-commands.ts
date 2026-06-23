
'use server';
/**
 * @fileOverview A Genkit flow for generating MikroTik RouterOS command snippets from natural language descriptions.
 * Now optimized to handle Vietnamese input descriptions.
 *
 * - generateRouterOSCommands - A function that handles the RouterOS command generation process.
 * - GenerateRouterOSCommandsInput - The input type for the generateRouterOSCommands function.
 * - GenerateRouterOSCommandsOutput - The return type for the generateRouterOSCommands function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateRouterOSCommandsInputSchema = z.object({
  description: z
    .string()
    .describe('A natural language description (English or Vietnamese) of the MikroTik network configuration goal.'),
});
export type GenerateRouterOSCommandsInput = z.infer<typeof GenerateRouterOSCommandsInputSchema>;

const GenerateRouterOSCommandsOutputSchema = z.object({
  commands: z
    .string()
    .describe(
      'The generated MikroTik RouterOS command snippets as a single string, suitable for direct execution.'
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
  prompt: `You are an expert MikroTik network administrator and configuration assistant.
Your task is to translate a natural language description (which might be in English or Vietnamese) of a network configuration goal into precise and correct MikroTik RouterOS command snippets.

The user will provide a description of what they want to achieve. Generate the RouterOS commands required to accomplish this goal. Ensure the syntax is correct and the commands are ready for direct execution on a MikroTik device.

Only output the RouterOS commands. If you add comments within the commands, you can write them in Vietnamese to help the user.

Description: {{{description}}}`,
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
