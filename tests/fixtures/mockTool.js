import { z } from 'zod';

const inputSchema = z.object({
  value: z.string().default('fixture'),
});

const mockTool = {
  name: 'fixture_tool',
  description: 'Fixture tool for registry tests',
  inputSchema,
  async execute({ input }) {
    return {
      success: true,
      data: {
        echoed: input.value,
      },
    };
  },
};

export default mockTool;
