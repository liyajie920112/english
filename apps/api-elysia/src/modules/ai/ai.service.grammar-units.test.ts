import assert from 'node:assert/strict';
import test from 'node:test';
import { AiService } from './ai.service';

test('normalizeGrammarUnits trims standalone adverbials out of object phrases', () => {
  const service = new AiService() as any;
  const units = service.normalizeGrammarUnits([
    {
      id: 'g1',
      role: 'subject',
      text: 'I',
      chineseText: '我',
      explanation: '主语',
      order: 1,
    },
    {
      id: 'g2',
      role: 'predicate',
      text: 'like',
      chineseText: '喜欢',
      explanation: '谓语',
      order: 2,
    },
    {
      id: 'g3',
      role: 'object',
      text: 'to drink a cup of coffee every day',
      chineseText: '每天喝一杯咖啡',
      explanation: '宾语',
      order: 3,
    },
    {
      id: 'g4',
      role: 'adverbial',
      text: 'every day',
      chineseText: '每天',
      explanation: '时间状语',
      order: 4,
    },
  ]);

  assert.equal(units[2]?.text, 'to drink a cup of coffee');
  assert.equal(units[3]?.text, 'every day');
});
