function handler(event) {
  var request = event.request;
  var uri = request.uri;

  // "/"で終わる場合、または拡張子がない場合は index.html を補完する
  if (uri.endsWith('/')) {
    request.uri += 'index.html';
  } else if (!uri.includes('.')) {
    request.uri += '/index.html';
  }

  return request;
}
