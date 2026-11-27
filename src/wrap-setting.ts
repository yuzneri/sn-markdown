export interface WrapSetting {
  /** 表示する折り返し。ロック中に切り替えていればその値、なければ保存した値、未設定なら折り返す */
  wrap(saved: boolean | undefined, locked: boolean): boolean
  /** ロック中に折り返しを切り替えた。ロックしたノートは保存できない（SN が警告を出して捨てる）ので、ロック中の表示にだけ使う */
  wrapWhileLocked(wrap: boolean): void
  /** ロックが外れた。ロック中に切り替えた折り返しを捨てる */
  unlocked(): void
}

/** 1 つのノートについて、表示する折り返しを決める。ロック中に切り替えた値を覚えておく */
export function createWrapSetting(): WrapSetting {
  let lockedWrap: boolean | undefined
  return {
    wrap(saved, locked) {
      return (locked ? lockedWrap : undefined) ?? saved ?? true
    },
    wrapWhileLocked(wrap) {
      lockedWrap = wrap
    },
    unlocked() {
      lockedWrap = undefined
    },
  }
}
