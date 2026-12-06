import 'package:dio/dio.dart';

/// Repeats a GET when the connection drops, at most twice.
///
/// Writes are never repeated: the first one may have worked. Timeouts aren't
/// either, because the user has already waited long enough.
class RetryReadsInterceptor extends Interceptor {
  RetryReadsInterceptor(
    this._dio, {
    this.delays = const [
      Duration(milliseconds: 500),
      Duration(milliseconds: 1500),
    ],
  });

  static const _attemptKey = 'retryReadsAttempt';

  final Dio _dio;

  /// Wait before each repeat. Its length is the number of repeats.
  final List<Duration> delays;

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final request = err.requestOptions;
    final attempt = request.extra[_attemptKey] as int? ?? 0;
    final canRetry =
        request.method == 'GET' &&
        err.type == DioExceptionType.connectionError &&
        attempt < delays.length;
    if (!canRetry) return handler.next(err);

    await Future<void>.delayed(delays[attempt]);
    request.extra[_attemptKey] = attempt + 1;
    try {
      handler.resolve(await _dio.fetch<dynamic>(request));
    } on DioException catch (error) {
      handler.reject(error);
    }
  }
}
