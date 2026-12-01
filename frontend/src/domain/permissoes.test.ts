import { describe, expect, it } from 'vitest';
import { alteracoes } from './permissoes';

describe('permissões', () => {
  it('conta só as permissões diferentes do que está salvo', () => {
    expect(alteracoes({ a: true, b: false, c: true }, { a: true, b: true, c: false })).toBe(2);
    expect(alteracoes({ a: true }, { a: true })).toBe(0);
  });
});
