# TurboWarp Clones

<img src="assets/block-icon.svg" alt="" width="48" height="48">

[English](README.md) | 日本語

「村人」のクローンを登録キーで探し、その個体だけにイベントを送れます。Plus Editor の一覧を開く必要はありません。単体版 `dist/turbowarp-clones.js` は VM の参照が必要なので、サンドボックス外で読み込んでください。作品に保存する拡張 ID は `kubohiroyaactors` です。[26 ブロックの定義](src/block-definitions.json) と [公開 API](src/api.ts) は暫定です。

旧名は TurboWarp Actors です。既存作品の拡張 ID と opcode を維持し、旧 API の `installActors` と新しい `installClones` は同じサービスを返します。従来の名前ブロックは `actorName` 変数を使い、[キー操作の5ブロック](https://github.com/kubohiroya/turbowarp-clones/issues/7) は変数から独立して動作します。

カタログでは Events を依存先に指定し、Events から Named Values を読み込みます。個別配送にはこの2件が必要です。条件関数で検索する場合は Named Functions も追加してください。

## 作品例

1. スプライト「村人」に3体のクローンを作ります。生成後に各クローンで「このクローンのキーを [花子] として登録する」を実行します。キーは花子・太郎・次郎のように別々の値を使います。
2. Named Values で用途がイベントの全体シンボル「到着」を作ります。村人の「自分宛ての [到着] が届くたびに」に「自分宛てのイベントの内容」を言うブロックをつなぎます。
3. ステージで「[村人] にキー [花子] がある」を確認し、「[村人] のキー [花子] に [到着] をデータ [ようこそ] とともに送る」を実行します。花子だけが「ようこそ」と言います。「[村人] のキー [花子] のクローン」で取得した参照は、「自分のキーを解除する」の後も、その個体が生きている間は使えます。
4. 「[村人] の各クローンについて」の中で「現在の参照」の x 座標を調べられます。反復は呼出元で生成順に進み、無名も含みます。途中で消えた個体は飛ばし、新しい個体は次回に回します。ステージの増減ハットでは、次のステップから「その個体の [名前]」などで最後の状態を読めます。同一ステップ内に生成・消滅した個体は通知しません。

## ホストへの接続

次は新しい VM に一度だけ接続する例です。Named Values 0.7.1 と個別配送対応版の Events を使います。個別配送の内容は「自分宛てのイベントの内容」で読みます。Named Values の標準イベント用の `@event` はそのままです。すでに提供済みのサービスはホストで共有してください。import だけでは登録しません。実行中の `util.target` とシンボル ID から `notify(util.target, '村人', '花子', symbolId)` を呼びます。シンボル ID は表示名と区別してください。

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

- `installClones(runtime)` は VM ごとに同じサービスを返します。初回に `{projectOpcode}` を指定できます。ホストは実体を `forTarget` に渡します。ハットは Plus VM の `getThreadExecutionPort().startScript` と実行通知を使います。Events の `attachContext` で受信中のスレッドに内容を結び、終了・中断で解除します。`sendTo` は受理件数を返し、該当なしは成功で 0 です。
- `read(ref)` は参照、スプライト名、名前、座標、向き、大きさ、表示状態の読み取り専用の写しを返します。`readVariable(ref, {ownerId, variableId})` は指定したクローンの専用変数を直接読みます。`hasVariable` は値を読まずに有無を確認します。`listVariables(ref)` は原本ID、変数ID、名前を持つ読み取り専用の一覧を返します。ブロックの一覧は変数名のJSON配列です。値が配列やオブジェクトの場合、APIは写し、ブロックはJSON文字列を返します。公開設定も Named Values の登録も不要です。原本には標準の「調べる」を使います。ステージ変数・クラウド変数・リスト・スコープ変数は除外します。メニューには変数IDを保存し、名前で代用しません。同じスプライトのファイルを2回取り込むと変数IDが重なるので、対象のクローンの原本が持つ変数を読み、一覧では「勇者, 勇者2 / HP」と1つにまとめます。スプライトを複製すると、複製先のブロックの選択を複製先の変数に付け替えます。ほかのスプライトの変数を選んだブロックは変えません。削除された変数を選んだブロックには「（削除された変数）」と表示します。旧形式の原本IDは実行時の原本と一致する場合に限り有効です。`findWhere({ownerId}, predicate)` は Named Functions に関数名または捕捉付きの関数参照の JSON 文字列と各参照を順次渡します。真偽値だけを受け付け、ブロックは JSON の配列を返します。
- 条件の関数には `callResult` のある Named Functions 0.30.0 以降が必要で、なければ `UNAVAILABLE` です。失敗は `NOT_FOUND`、`OUT_OF_SCOPE`、`CALL_FAILED` など Named Functions のコードをそのまま返し、真偽以外の結果は `NOT_BOOLEAN` です。`findWhere({ownerId}, predicate, {signal})` で個別に中断できます。ブロック実行では呼出元スクリプトの停止時にも、処理中の条件判定を中断します。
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
if (added.ok && destination.ok && sender.sendToKey) {
  const result = await sender.sendToKey(destination.value, 'seat-1', {symbolId}, 'arrived')
  if (!result.ok) throw Error(result.code)
}
```

キーはスプライトごとに一意です。前後の空白を除き、英字の大小は区別します。空は `INVALID_KEY` です。登録と解除はクローン自身に限ります。同じキーを再登録しても影響はなく、空いている別のキーを登録すれば置き換わります。衝突時は `DUPLICATE_KEY` となり、双方の登録を維持します。`unregisterKey()` は繰り返し呼べます。未登録のキーに対して `hasKey({ownerId}, key)` は偽、`getByKey` は `NOT_FOUND` を返します。キーや変数の変更で個体参照は変わりません。キーは複製されず、削除・全停止・再実行・再読込・破棄で該当する登録が失効します。キーと参照の対応表は作品に保存されません。

ホストには購読と解除が可能なイベント通知、`runtime.targets` の末尾への追加、削除ごとの `targetWasRemoved` が必要です。`PROJECT_CHANGED` でスプライト名を更新し、受信ハットの索引を無効化します。この条件を満たさないホストでは拡張登録前の初回接続で `{targetNotifications: false}` を指定します。この指定時やイベント未対応時はキー操作が `UNAVAILABLE` を返し、既存操作は対象一覧を再照合します。呼び出し前に `supportsCloneKeys(service)` で新しい API の有無を確認します。キー機能を持たない旧サービスが先に登録された場合、この判定は偽になります。未対応なら名前検索や一斉送信に切り替えずに停止してください。

初回構築後は Map と実体の照合でキーを検索します。VM の生成通知は変数の複製よりも早いので、対象が実行時の配列に追加されてから登録します。並べ替えや配列位置の不一致では対象を再照合することがあります。編集や提供者の変更時は受信先の登録を更新します。従来の名前・条件関数による検索は対象スプライトのクローンを列挙します。

## キー指定の個別配送と対応状況

- `sendToKey({ownerId}, key, event, data)` はキーを1回だけ引き、得られた参照で `sendTo` を呼びます。戻り値は受理した専用ハットの件数です。該当なしは成功で0件。待機中にキーの所有者が変わっても最初の個体に配送し、宛先が削除されたら `STALE_REF` で終了します。
- `service.capabilities?.()` は登録や送信をせず、通知に対応したキー操作の可否を `keys`、Events とスレッド実行ポートによる個別配送の可否を `targeted` で返します。キー検索のみ対応する版もあるため、送信前に `sender.sendToKey` の有無も確認してください。未対応時に全体送信や名前検索へ切り替えません。
- モジュール版の `eventBlockMetadata(projectOpcode?)` は解析用に `sendTo`・`sendToKey` の入力と `whenAddressed` のフィールドを返します。イベント欄はすべて `EVENT` です。`KEY` は宛先を選ぶ値です。

## ビルドと検証

Node.js 26 と pnpm 12.31.0 を使います。単体版、マニフェスト、型付き ESM を生成します。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check
```

配布前に `pnpm release:archive` で ZIP、`npm pack --ignore-scripts` で npm 用アーカイブをローカルに作成できます。公開は版と一致するタグと npm 側の公開設定を別途用意してから行います。

単体版の検証では、[共通試験](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447) のローカルカタログから導入し、SB3 の保存・再読込と Plus Packager のオフライン HTML を確認しました。公開カタログ経由の確認は配布版の固定後に行います。

隣にビルド済みの `turbowarp-events` と `turbowarp-named-values` があり、後者のテスト用依存と Playwright Chromium が利用可能なら、`node tests/integration/run.mjs` でヘッドレスの実 VM を検証できます。日英、コンパイラー有効・無効で3体の反復、増加ハット、5つのキー操作ブロックと個別受信、満杯待ち中の削除と同じキーでの再作成、旧参照と待機中の送信の失効、全停止を確認します。同じシンボルでも個別配送は指定したクローンだけ、通常配送は原本と3体のクローンが各1回受信することを単体版で照合します。変数メニューで選んだ専用変数の名前を変えても、同じ ID から対象個体の値を読めることを確認します。

切り戻すときはサービスを `dispose()` してホストの結線を外し、固定版を戻します。保存済み作品の変数やブロックを削除せず、使用中の作品には対応版を残してください。

## 関連 Issue

[#442](https://github.com/kubohiroya/turbowarp-plus-packages/issues/442) · [#429](https://github.com/kubohiroya/turbowarp-plus-packages/issues/429) · [#452](https://github.com/kubohiroya/turbowarp-plus-packages/issues/452) · [#453](https://github.com/kubohiroya/turbowarp-plus-packages/issues/453) · [#462](https://github.com/kubohiroya/turbowarp-plus-packages/issues/462) · [#447](https://github.com/kubohiroya/turbowarp-plus-packages/issues/447)

ビルド構成は [turbowarp-extension-template 0.13.5](https://github.com/kubohiroya/turbowarp-extension-template/tree/57bc0de6de4babb5211cc14da9110bed00e1c2a5) を基にしています。[MPL-2.0](LICENSE) で提供します。
