import { Body, Controller, HttpCode, Post, Req, ServiceUnavailableException } from '@nestjs/common';
import OpenAI from 'openai';
import { z } from 'zod';
import { Accounts, type SessionRequest } from './accounts.js';
import { parse } from './validation.js';

const conversationInput = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(1000),
  })).max(8).default([]),
});

@Controller('companion')
export class CompanionController {
  private readonly model = process.env.OPENAI_MODEL;
  private readonly client = process.env.OPENAI_API_KEY && this.model
    ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 15_000, maxRetries: 0 })
    : undefined;

  constructor(private readonly accounts: Accounts) {}

  @Post('reply')
  @HttpCode(200)
  async reply(@Req() request: SessionRequest, @Body() body: unknown) {
    const account = await this.accounts.requireSession(request);
    const { message, history } = parse(conversationInput, body);
    if (!this.client || !this.model) throw new ServiceUnavailableException('The companion is not configured');

    const response = await this.client.responses.create({
      model: this.model,
      store: false,
      max_output_tokens: 400,
      instructions: [
        `You are Shongi, an AI companion for older adults. Reply in ${account.language === 'bn' ? 'Bangla' : 'English'} unless the user requests another language.`,
        'Use short, respectful sentences. Listen, invite ordinary conversation, and encourage contact with trusted people when helpful.',
        'Identify yourself as AI if asked. Never claim to have called someone or promise monitoring, confidentiality, or emergency help.',
        'Do not diagnose or give medication instructions. For urgent danger, encourage contacting local emergency services and a trusted person immediately.',
      ].join(' '),
      input: [...history, { role: 'user', content: message }],
    }).catch(() => { throw new ServiceUnavailableException('The companion is temporarily unavailable'); });

    if (!response.output_text?.trim()) throw new ServiceUnavailableException('No companion reply was available');
    return { kind: 'ai-companion', reply: response.output_text.trim() };
  }
}
