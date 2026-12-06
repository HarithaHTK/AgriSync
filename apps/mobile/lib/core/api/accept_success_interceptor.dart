import 'package:dio/dio.dart';

/// Accepts every 2xx answer.
///
/// The generated client accepts only the exact code in the API docs. If the
/// docs said 201 and the server sent 200, an action that worked would look
/// like a failure, and the user might do it twice.
class AcceptSuccessInterceptor extends Interceptor {
  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    options.validateStatus = (status) =>
        status != null && status >= 200 && status < 300;
    handler.next(options);
  }
}
