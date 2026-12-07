import 'package:agrisync/core/api/accept_success_interceptor.dart';
import 'package:agrisync/core/api/auth_interceptor.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/retry_reads_interceptor.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/auth/session_store.dart';
import 'package:agrisync/core/config/app_config.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final dioProvider = Provider<Dio>((ref) {
  final dio = Dio(
    BaseOptions(
      baseUrl: ref.watch(appConfigProvider).apiBaseUrl.toString(),
      connectTimeout: const Duration(seconds: 10),
      sendTimeout: const Duration(seconds: 20),
      receiveTimeout: const Duration(seconds: 20),
    ),
  );
  dio.interceptors.addAll([
    AcceptSuccessInterceptor(),
    AuthInterceptor(
      readToken: ref.watch(sessionStoreProvider).token,
      // Read when it happens: the session controller itself depends on this
      // client.
      onSignedOut: (token) => ref.read(sessionProvider.notifier).expire(token),
    ),
    RetryReadsInterceptor(dio),
  ]);
  ref.onDispose(dio.close);
  return dio;
});

/// The generated API client. Only repositories use it, inside `apiCall`.
final apiProvider = Provider<AgriSyncApi>(
  (ref) => AgriSyncApi(ref.watch(dioProvider)),
);
