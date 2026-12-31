# TurboWarp Clones

<img src="assets/block-icon.svg" alt="" width="48" height="48">

[English](README.md) | 日本語

「村人」のクローンを名前で探し、その個体だけにイベントを送れます。Plus Editor の一覧を開く必要はありません。単体版 `dist/turbowarp-clones.js` は VM の参照が必要なので、サンドボックス外で読み込んでください。開発用 ID は `kubohiroyaactors` です。[21 ブロックの定義](src/block-definitions.json) と [公開 API](src/api.ts) は暫定です。

旧名は TurboWarp Actors です。既存作品の拡張 ID と opcode を維持し、旧 API の `installActors` と新しい `installClones` は同じサービスを返します。従来の名前ブロックは `actorName` 変数を使います。ホストからは変数に依存せず[キーを登録して検索](https://github.com/kubohiroya/turbowarp-clones/issues/6)できます。キーを使うブロックは [#7](https://github.com/kubohiroya/turbowarp-clones/issues/7) で追加予定です。

## 作品例

1. スプライト「村人」に、このスプライトのみの変数 `actorName` を作ります。3体のクローンを作り、各クローンで「自分のクローン名を … にする」を実行して別々に命名します。空文字で解除できます。直接編集も反映します。
2. Named Values で用途がイベントの全体シンボル「到着」を作ります。村人の「自分宛ての [到着] が届くたびに」に「自分宛てのイベントの内容」を言うブロックをつなぎます。
3. ステージで「[村人] の [花子] の参照」を取得し、この参照に「到着」を「ようこそ」とともに送ります。花子だけが「ようこそ」と言います。通常の受信や標準メッセージには配送しません。
4. 「[村人] の各クローンについて」の中で「現在の参照」の x 座標を調べられます。反復は呼出元で生成順に進み、無名も含みます。途中で消えた個体は飛ばし、新しい個体は次回に回します。ステージの増減ハットでは、次のステップから「その個体の [名前]」などで最後の状態を読めます。同一ステップ内に生成・消滅した個体は通知しません。

## ホストへの接続

次は新しい VM に一度だけ接続する例です。Named Values 0.6.0 と個別配送対応版の Events を使います。個別配送の内容は「自分宛てのイベントの内容」で読みます。Named Values の標準イベント用の `@event` はそのままです。すでに提供済みのサービスはホストで共有してください。import だけでは登録しません。実行中の `util.target` とシンボル ID から `notify(util.target, '村人', '花子', symbolId)` を呼びます。シンボル ID は表示名と区別してください。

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
    async notify(caller, sprite, name, symbolId) {
      const api = clones.forTarget(caller)
      const match = api.find(sprite, name)
      if (!match.ok) return match
      return api.sendTo(match.value, {symbolId}, 'arrived')
    },
    dispose() {
      clones.dispose()
      events.dispose()
    }
  }
}
```

- `installClones(runtime)` は VM ごとに同じサービスを返します。初回に `{projectOpcode}` を指定できます。ホストは実体を `forTarget` に渡します。ハットは Plus VM の `getThreadExecutionPort().startScript` と実行通知を使います。Events の `attachContext` で受信中のスレッドに内容を結び、終了・中断で解除します。`sendTo` は受理件数を返し、該当なしは成功で 0 です。
- `read(ref)` は参照、スプライト名、名前、座標、向き、大きさ、表示状態の読み取り専用の写しを返します。`readVariable(ref, {ownerId, variableId})` は指定したクローンの専用変数を直接読みます。`hasVariable` は値を読まずに有無を確認します。`listVariables(ref)` は原本ID、変数ID、名前を持つ読み取り専用の一覧を返します。ブロックの一覧は変数名のJSON配列です。値が配列やオブジェクトの場合、APIは写し、ブロックはJSON文字列を返します。公開設定も Named Values の登録も不要です。原本には標準の「調べる」を使います。ステージ変数・クラウド変数・リスト・スコープ変数は除外します。メニューには一意な変数IDを保存し、名前で代用しません。旧形式の原本IDは実行時の原本と一致する場合に限り有効です。`findWhere({ownerId}, predicate)` は Named Functions に関数名または捕捉付きの関数参照の JSON 文字列と各参照を順次渡します。真偽値だけを受け付け、ブロックは JSON の配列を返します。
- Named Functions 0.29.1 では `resolve` と `call` を使います。呼出元から見えない関数や未定義の関数は `NOT_FOUND`、呼び出し失敗は `EXECUTION_FAILED`、真偽以外の結果は `NOT_BOOLEAN` です。`callResult` がある版はその結果コードを保持します。`findWhere({ownerId}, predicate, {signal})` で個別に中断できます。ブロック実行では呼出元スクリプトの停止時にも、処理中の条件判定を中断します。
- 参照は同一 VM の1回の実行内でのみ有効です。停止、次の緑の旗、作品切替で待機と `onChange` 購読も破棄します。再実行時に `forTarget` で取得し直してください。購読ごとの解除関数もあります。API の失敗は `{ok:false, code}` で、例に `STALE_REF`、`NOT_FOUND`、`AMBIGUOUS`、`UNAVAILABLE` があります。ブロックは空文字または偽を返し、エラーは同じスレッドの次の成功まで「直前のクローン操作のエラー」で読めます。

## クローンのキーを登録して使う

VM に追加された後でクローン自身がキーを登録します。実行ごとに原本を特定すると、取得した参照で既存の状態取得や個別送信の API を使えます。

```js
import {installClones, supportsCloneKeys} from '@kubohiroya/turbowarp-clones'

const service = installClones(runtime)
if (!supportsCloneKeys(service)) throw Error('UNAVAILABLE')
const source = service.forTarget(clone)
const destination = service.resolveSprite('村人')
const added = source.registerKey('seat-1')
const sender = service.forTarget(stage)
if (added.ok && destination.ok) {
  const ref = sender.getByKey(destination.value, 'seat-1')
  if (ref.ok) await sender.sendTo(ref.value, {symbolId}, 'arrived')
}
```

キーはスプライトごとに一意です。前後の空白を除き、英字の大小は区別します。空は `INVALID_KEY` です。登録と解除はクローン自身に限ります。同じキーを再登録しても影響はなく、空いている別のキーを登録すれば置き換わります。衝突時は `DUPLICATE_KEY` となり、双方の登録を維持します。`unregisterKey()` は繰り返し呼べます。未登録のキーに対して `hasKey({ownerId}, key)` は偽、`getByKey` は `NOT_FOUND` を返します。キーや変数の変更で個体参照は変わりません。キーは複製されず、削除・全停止・再実行・再読込・破棄で該当する登録が失効します。キーと参照の対応表は作品に保存されません。

ホストには購読と解除が可能なイベント通知、`runtime.targets` の末尾への追加、削除ごとの `targetWasRemoved` が必要です。`PROJECT_CHANGED` でスプライト名を更新し、受信ハットの索引を無効化します。この条件を満たさないホストでは拡張登録前の初回接続で `{targetNotifications: false}` を指定します。この指定時やイベント未対応時はキー操作が `UNAVAILABLE` を返し、既存操作は対象一覧を再照合します。呼び出し前に `supportsCloneKeys(service)` で新しい API の有無を確認します。古いサービスが先に登録された場合は登録を維持し、この判定は偽になります。未対応なら名前検索や一斉送信に切り替えずに停止してください。

初回構築後は Map と実体の照合でキーを検索します。VM の生成通知は変数の複製よりも早いので、対象が実行時の配列に追加されてから登録します。並べ替えや配列位置の不一致では対象を再照合することがあります。編集や提供者の変更時は受信先の登録を更新します。従来の名前・条件関数による検索は対象スプライトのクローンを列挙します。

## ビルドと検証

Node.js 26 と pnpm 11.28.8 を使います。単体版、マニフェスト、型付き ESM を生成します。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check
```

隣にビルド済みの `turbowarp-events` と `turbowarp-named-values` があり、後者のテスト用依存と Playwright Chromium が利用可能なら、`node tests/integration/run.mjs` でヘッドレスの実 VM を検証できます。日英、コンパイラー有効・無効で3体の反復、増加ハット、キー登録と個別受信、満杯待ち中の削除と同じキーでの再作成、旧参照と待機中の送信の失効、全停止を確認します。配布 HTML と既存作品の回帰確認は [互換性試験](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447) に残ります。

切り戻すときはサービスを `dispose()` してホストの結線を外し、固定版を戻します。保存済み作品の変数やブロックを削除せず、使用中の作品には対応版を残してください。

## 関連 Issue

[#442](https://github.com/kubohiroya/turbowarp-plus-packages/issues/442) · [#429](https://github.com/kubohiroya/turbowarp-plus-packages/issues/429) · [#452](https://github.com/kubohiroya/turbowarp-plus-packages/issues/452) · [#453](https://github.com/kubohiroya/turbowarp-plus-packages/issues/453) · [#462](https://github.com/kubohiroya/turbowarp-plus-packages/issues/462) · [#447](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447)

ビルド構成は [turbowarp-extension-template 0.13.5](https://github.com/kubohiroya/turbowarp-extension-template/tree/57bc0de6de4babb5211cc14da9110bed00e1c2a5) を基にしています。[MPL-2.0](LICENSE) で提供します。
