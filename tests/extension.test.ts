import {describe, expect, it, vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {parseExtensionBuildSettings} from '@kubohiroya/turbowarp-extension-manifest/build-profile';
import {bundleModuleMetadata, createExtension, eventBlockMetadata, type Clones, type ScratchApi} from '../src/bundle-module.js';
import {extensionConfig} from '../src/config.js';
import definitions from '../src/block-definitions.json' with {type: 'json'};

function host(language: string): ScratchApi {
  return {
    extensions: {unsandboxed: false, register: vi.fn()},
    BlockType: {COMMAND: 'command', REPORTER: 'reporter', BOOLEAN: 'Boolean', HAT: 'hat'},
    ArgumentType: {STRING: 'string', NUMBER: 'number', BOOLEAN: 'Boolean'},
    Cast: {toString: String, toNumber: Number, toBoolean: Boolean},
    translate: Object.assign((message: string | {default: string}) =>
      typeof message === 'string' ? message : message.default, {language})
  };
}

describe('Clones', () => {
  it('matches the build settings, block definition and icon', () => {
    expect(parseExtensionBuildSettings(extensionConfig).id).toBe('kubohiroyaactors');
    expect(bundleModuleMetadata.id).toBe(extensionConfig.id);
    expect(extensionConfig.blockIconURI).toBe('data:image/svg+xml;base64,' +
      readFileSync('assets/block-icon.svg').toString('base64'));
    const scratch = host('en');
    const instance = createExtension(scratch);
    expect(scratch.extensions.register).not.toHaveBeenCalled();
    expect(instance.getInfo().name).toBe('Clones');
    expect(extensionConfig.slug).toBe('turbowarp-clones');
    expect(instance.getInfo().blocks).toHaveLength(26);
    expect(instance.getInfo().blocks[0]).toEqual({
      opcode: 'hasProvider', blockType: 'Boolean', text: definitions.blocks[0]!.text, arguments: {}
    });
    expect(instance.hasProvider()).toBe(false);
  });

  it('describes direct event inputs and fields independently of live registrations', () => {
    const metadata = eventBlockMetadata(op => 'saved_' + op);
    expect(metadata.map(m => [m.operation, m.opcode, m.location])).toEqual([
      ['whenAddressed', 'saved_whenAddressed', 'field'],
      ['sendTo', 'saved_sendTo', 'input'],
      ['sendToKey', 'saved_sendToKey', 'input']
    ]);
    expect(eventBlockMetadata().every(m => m.opcode === 'kubohiroyaactors_' + m.operation &&
      m.targeted && !m.waitsForCompletion && m.eventField === 'EVENT')).toBe(true);
    expect(Object.isFrozen(metadata) && metadata.every(Object.isFrozen)).toBe(true);
  });

  it.each(['ja', 'en'])('keeps all five key block arguments in sync (%s)', language => {
    const blocks = createExtension(host(language)).getInfo().blocks;
    for (const opcode of ['registerKey', 'unregisterKey', 'getByKey', 'hasKey', 'sendToKey']) {
      const block = blocks.find(item => item.opcode === opcode)!;
      expect(block.text.includes('キー')).toBe(language === 'ja');
      if (opcode !== 'unregisterKey') expect(block.arguments.KEY?.defaultValue).toBe(language === 'ja' ? '花子' : 'Hanako');
      expect([...block.text.matchAll(/\[([A-Z]+)\]/g)].map(m => m[1]).sort()).toEqual(Object.keys(block.arguments).sort());
      if (opcode === 'registerKey' || opcode === 'unregisterKey') expect(block.filter).toEqual(['sprite']);
    }
  });

  it.each(['en', 'ja'])('preserves saved opcodes and argument names (%s)', language => {
    const {blocks} = createExtension(host(language)).getInfo();
    const signatures = blocks.map(block => [block.opcode, ...Object.keys(block.arguments).sort()].join(' '));
    expect(signatures.sort()).toEqual([
      'changeProperty PROPERTY', 'count SPRITE', 'current', 'eventData', 'find NAME SPRITE',
      'findWhere PREDICATE SPRITE', 'forEach SPRITE', 'getByKey KEY SPRITE', 'hasKey KEY SPRITE',
      'hasProvider', 'hasVariable REF VARIABLE', 'isClone', 'lastError', 'listVariables REF', 'myName',
      'nameSelf NAME', 'read PROPERTY REF', 'readVariable REF VARIABLE', 'registerKey KEY', 'self',
      'sendTo DATA EVENT REF', 'sendToKey DATA EVENT KEY SPRITE', 'unregisterKey', 'valid REF',
      'whenAddressed EVENT', 'whenChanged KIND SPRITE'
    ]);
  });

  it('keeps provider state per instance and never calls it during inspection', () => {
    const provider = new Proxy({} as Clones, {get() { throw Error('unexpected provider access'); }});
    const scratch = host('ja-JP');
    const connected = createExtension(scratch, provider);
    expect(connected.getInfo().name).toBe('クローン');
    expect(connected.getInfo().blocks[0]?.text).toBe('クローン API に接続している');
    expect(connected.api).toBe(provider);
    expect(connected.hasProvider()).toBe(true);
    expect(createExtension(scratch).hasProvider()).toBe(false);
  });
});
