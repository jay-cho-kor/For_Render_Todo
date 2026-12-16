export function check(condition, message = '입력값을 확인해 주세요.', status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status, showMessage: true })
}

export function id(value) {
  const n = Number(value)
  check((typeof value === 'number' || typeof value === 'string') &&
    Number.isInteger(n) && n > 0 && n <= 2147483647, '유효하지 않은 번호입니다.')
  return n
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err)
  if (err.showMessage) return res.status(err.status).json({ error: err.message })
  if (err.type === 'entity.parse.failed' || /^(22|23)/.test(err.code)) {
    return res.status(400).json({ error: '잘못된 입력이거나 참조할 수 없는 항목입니다.' })
  }
  if (err.status === 413) return res.status(413).json({ error: '입력 내용이 너무 깁니다.' })
  console.error(req.method, req.path, err.code || err.name)
  res.status(500).json({ error: '서버에 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
}
