# TurboWarp Clones

<img src="assets/block-icon.svg" alt="" width="48" height="48">

English | [日本語](README.ja.md)

Find a clone by a registered key and send an event to that clone alone. The standalone extension `dist/turbowarp-clones.js` needs access to the VM and runs unsandboxed. Projects store the extension ID `kubohiroyaactors`. The [26 block definitions](src/block-definitions.json) and [host API](src/api.ts) are provisional.

Formerly TurboWarp Actors. Existing IDs and opcodes are unchanged. The legacy `installActors` and current `installClones` return the same service. The name blocks still use `actorName`. The [five key blocks](https://github.com/kubohiroya/turbowarp-clones/issues/7) work independently of variables.

The catalog declaration requires Events, which in turn requires Named Values. Both are needed for targeted delivery. Add Named Functions for predicate searches.

## Example project

1. Make three clones of Villager. On each clone, run **register [Hanako] as my clone key** with a distinct key, such as Hanako, Taro or Jiro.
2. In Named Values, create a global symbol called Arrival for event use. On Villager, connect **when I receive [Arrival] directly** to a say block that reads **direct event data**.
3. On the stage, check **does [Villager] have key [Hanako]?** and **send [Arrival] with data [Welcome] to [Villager] with key [Hanako]**. Only Hanako says “Welcome”. A reference from **clone of [Villager] with key [Hanako]** stays valid for that live clone after **release my clone key**.
4. Inspect the x coordinate of **current reference** inside **for each clone of [Villager]**. The loop runs on the caller in creation order, includes unnamed clones and skips removed ones. New clones join the next loop. On the stage, the change hat exposes the last snapshot through **changed clone's [name]** and other properties at the next step. Clones created and removed within one step are silent.

## Host integration

This example connects a fresh VM once, using Named Values 0.7.1 and an Events build with targeted delivery. Read direct payloads with **direct event data**. Named Values keeps its own `@event` for native events. Reuse existing services on a configured host. Importing the module does not register blocks. Call `notify(util.target, 'Villager', 'Hanako', symbolId)` with the executing target and the event symbol's ID. The display name is separate.

```js
import {createExtension as values} from '@kubohiroya/turbowarp-named-values'
import {installEvents} from '@kubohiroya/turbowarp-events'
import {createExtension, installClones} from '@kubohiroya/turbowarp-clones'

export function register(scratch) {
  const runtime = scratch.vm.runtime
  scratch.extensions.register(values(scratch))
  const events = installEvents(runtime)
  const extension = createExtension(scratch)
  scratch.extensions.register(extension)
  const clones = installClones(runtime)

  return {
    async notify(caller, sprite, key, symbolId) {
      const owner = clones.resolveSprite?.(sprite)
      const api = clones.forTarget(caller)
      if (!owner || !api.sendToKey) return {ok: false, code: 'UNAVAILABLE'}
      return owner.ok ? api.sendToKey(owner.value, key, {symbolId}, 'arrived') : owner
    },
    dispose() {
      clones.dispose()
      events.dispose()
    }
  }
}
```

- `installClones(runtime)` returns the same service per VM. The first installation accepts `{projectOpcode}`. Pass the real target to `forTarget`. Hats use the Plus VM's `getThreadExecutionPort().startScript` and step notifications. Events attaches the receiving thread's context through `attachContext` until completion or cancellation. `sendTo` returns the number of admissions, including zero for no matching receivers.
- `read(ref)` returns a frozen copy of the reference, sprite, name, coordinates, direction, size and visibility. `readVariable(ref, {ownerId, variableId})` reads a local scalar directly from the selected clone. `hasVariable` checks it without reading the value. `listVariables(ref)` returns frozen records with owner ID, variable ID and name. The list block reports a JSON array of names. The read block uses JSON text for arrays and objects. The API copies them. No variable permission or Named Values registration is needed. Use Scratch sensing for the original. Stage variables, cloud variables, lists and lexical scopes are excluded. Menus persist a variable ID and never fall back to names. Adding the same sprite file twice repeats its variable IDs, so blocks read the variable of the clone's own original, and the menu has one choice such as `Hero, Hero2 / HP`. When a sprite is duplicated, choices in the copy are changed to the variables of the copy. Choices of other sprites' variables stay. A block whose variable was deleted shows `(deleted variable)`. Legacy owner IDs must still match. `findWhere({ownerId}, predicate)` passes each reference in order to Named Functions using the function name or a JSON reference with captures. Only boolean results qualify. The block returns a JSON array.
- Predicates need `callResult`, in Named Functions 0.30.0 or later. Without it the result is `UNAVAILABLE`. Failures keep the code that Named Functions reports, such as `NOT_FOUND`, `OUT_OF_SCOPE` or `CALL_FAILED`, and a non-boolean result returns `NOT_BOOLEAN`. Pass `{signal}` as the third argument to `findWhere` to cancel just that query. Stopping a calling script also cancels its active predicate.
- References belong to one run of one VM. Stop all, a new green flag or a project change cancels pending work and `onChange` subscriptions. Reacquire the port with `forTarget` on restart. Each subscription also returns its own release function. Errors are `{ok:false, code}`, including `STALE_REF`, `NOT_FOUND`, `AMBIGUOUS` and `UNAVAILABLE`. Blocks return empty text or false. **Last clone error** retains the code until the next successful operation on that thread.

## Explicit clone keys

After the VM adds the clone, register its key from that clone's port. Resolve the sprite once per run and use the existing reference-based API to read state or send an event.

```js
import {installClones, supportsCloneKeys} from '@kubohiroya/turbowarp-clones'

const service = installClones(runtime)
if (!supportsCloneKeys(service)) throw Error('UNAVAILABLE')
const source = service.forTarget(clone)
const destination = service.resolveSprite('Villager')
const added = source.registerKey('seat-1')
const sender = service.forTarget(stage)
if (added.ok && destination.ok && sender.sendToKey) {
  const result = await sender.sendToKey(destination.value, 'seat-1', {symbolId}, 'arrived')
  if (!result.ok) throw Error(result.code)
}
```

Keys are trimmed, case sensitive and unique within one sprite. An empty key gives `INVALID_KEY`. Only a clone can register or release its own key. Registering the same key twice is safe. Choosing a free key replaces the old one. A collision returns `DUPLICATE_KEY` and preserves both mappings. `unregisterKey()` can be repeated. `hasKey({ownerId}, key)` reports false for a missing key, while `getByKey` returns `NOT_FOUND`. Neither changing the key nor editing a variable changes the reference. Clones do not inherit keys. Removal, stop all, a new run, reload and disposal invalidate the relevant mappings. Keys and references are never serialized.

The first installation requires target events with an unsubscribe method, append-only additions to `runtime.targets`, and a `targetWasRemoved` notification for each deletion. `PROJECT_CHANGED` refreshes sprite names and invalidates hat indexes. Hosts without these guarantees should install with `{targetNotifications: false}` before registration. In that mode or without event support, key operations report `UNAVAILABLE`. Legacy operations can reconcile the target list. Use `supportsCloneKeys(service)` to detect the new API before calling it. A previously installed service without keys keeps its identity and returns false from this check. Missing support must not trigger a name search or broadcast.

After initial indexing, key lookup uses maps and constant-time identity checks. The VM fires creation events before copying variables, so Clones indexes targets when they appear in the runtime array. Reordering or a changed slot may require rebuilding membership information. Menu edits and provider changes can invalidate receiver registrations. The existing name and predicate searches still examine the sprite's clones.

## Key delivery and capabilities

- `sendToKey({ownerId}, key, event, data)` looks up the key once and passes that reference to `sendTo`. It returns the number of admissions to direct hats, including zero for no match. A key change during a capacity wait keeps the original recipient. Removing it returns `STALE_REF`.
- `service.capabilities?.()` reports key support with target notifications (`keys`) and direct Events delivery with a thread execution port (`targeted`) without registering keys or sending messages. A previous build may support only key lookup. Check for `sender.sendToKey` as well. Missing support never triggers a broadcast or a name search.
- The module exports `eventBlockMetadata(projectOpcode?)` for static tools. It identifies the `EVENT` input on `sendTo` and `sendToKey`, and the `EVENT` field on `whenAddressed`. The `KEY` input selects the recipient.

## Build and test

Use Node.js 26 and pnpm 12.31.0. The build produces the standalone extension, manifest and typed ESM entry.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check
```

Use `pnpm release:archive` for the ZIP and `npm pack --ignore-scripts` for the npm archive. Both commands work locally. Release automation requires a matching version tag and npm publishing configuration.

The [compatibility suite](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447) verified SB3 round trips and Plus Packager offline HTML with a local catalog. Repeat the checks through the public catalog after pinning the released versions.

With built sibling checkouts of `turbowarp-events` and `turbowarp-named-values`, plus the latter's test dependencies and Playwright Chromium, run `node tests/integration/run.mjs`. The headless VM exercises English and Japanese with the compiler enabled and disabled. It checks three clones, iteration, addition hats, all five key blocks, directed delivery, invalidation of a waiting send when another clone takes the deleted clone’s key at queue capacity, and stop all. The standalone bundles use the same event symbol for both paths. Only the addressed clone handles the direct send. An ordinary send reaches the original and the three clones once each. The test also renames a local variable selected from the menu and verifies that the saved ID still reads the value on the same clone.

To roll back, call `dispose()`, remove the host wiring and restore the previous pin. Keep variables and saved blocks intact and retain a compatible build for projects that use them.

## Tracking

[#442](https://github.com/kubohiroya/turbowarp-plus-packages/issues/442) · [#429](https://github.com/kubohiroya/turbowarp-plus-packages/issues/429) · [#452](https://github.com/kubohiroya/turbowarp-plus-packages/issues/452) · [#453](https://github.com/kubohiroya/turbowarp-plus-packages/issues/453) · [#462](https://github.com/kubohiroya/turbowarp-plus-packages/issues/462) · [#447](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447)

Build tooling adapted from [turbowarp-extension-template 0.13.5](https://github.com/kubohiroya/turbowarp-extension-template/tree/57bc0de6de4babb5211cc14da9110bed00e1c2a5). [MPL-2.0](LICENSE).
