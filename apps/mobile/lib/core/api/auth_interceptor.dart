import 'package:dio/dio.dart';

/// Adds the session token to every request, and reports when the server says
/// the session is over.
class AuthInterceptor extends Interceptor {
  AuthInterceptor({required this.readToken, required this.onSignedOut});

  final Future<String?> Function() readToken;

  /// Called with the token that was refused.
  final Future<void> Function(String token) onSignedOut;

  /// A 401 here means a wrong email or password, not an ended session.
  static const _signInPaths = {'/api/auth/login', '/api/auth/register'};

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await readToken();
    if (token != null) options.headers['Authorization'] = 'Bearer $token';
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final header = err.requestOptions.headers['Authorization'];
    if (err.response?.statusCode == 401 &&
        header is String &&
        !_signInPaths.contains(err.requestOptions.path)) {
      await onSignedOut(header.replaceFirst('Bearer ', ''));
    }
    handler.next(err);
  }
}
