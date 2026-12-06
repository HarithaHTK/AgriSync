import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/retry_reads_interceptor.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/config/app_config.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/fake_server.dart';

void main() {
  /// The app's own dio, with a fake server and no waiting between repeats.
  Dio dioFor(FakeServer server) {
    final container = ProviderContainer(
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage()),
        appConfigProvider.overrideWithValue(
          AppConfig(apiBaseUrl: Uri.parse('http://test:3001')),
        ),
      ],
    );
    addTearDown(container.dispose);
    final dio = container.read(dioProvider)..httpClientAdapter = server;
    final index = dio.interceptors.indexWhere(
      (i) => i is RetryReadsInterceptor,
    );
    expect(index, isNonNegative);
    dio.interceptors[index] = RetryReadsInterceptor(
      dio,
      delays: const [Duration.zero, Duration.zero],
    );
    return dio;
  }

  final dropped = FakeServer.fail(DioExceptionType.connectionError);
  final ok = FakeServer.json(200, <Object?>[]);

  test('sends requests to the configured server', () async {
    final server = FakeServer([ok]);
    await AgriSyncApi(dioFor(server)).orders.getOrders();
    expect(
      server.requests.single.uri.toString(),
      'http://test:3001/api/orders',
    );
  });

  group('repeating', () {
    test('a read that drops twice still succeeds', () async {
      final server = FakeServer([dropped, dropped, ok]);
      await dioFor(server).get<dynamic>('/');
      expect(server.requests, hasLength(3));
    });

    test('a read gives up after two repeats', () async {
      final server = FakeServer([dropped]);
      await expectLater(
        dioFor(server).get<dynamic>('/'),
        throwsA(isA<DioException>()),
      );
      expect(server.requests, hasLength(3));
    });

    test('writes are sent once', () async {
      for (final method in ['POST', 'PATCH', 'PUT', 'DELETE']) {
        final server = FakeServer([dropped]);
        await expectLater(
          dioFor(server)
              .request<dynamic>('/', options: Options(method: method)),
          throwsA(isA<DioException>()),
        );
        expect(server.requests, hasLength(1), reason: method);
      }
    });

    test('timeouts and refusals are not repeated', () async {
      for (final answer in [
        FakeServer.fail(DioExceptionType.receiveTimeout),
        FakeServer.json(500, null),
        FakeServer.json(409, null),
      ]) {
        final server = FakeServer([answer]);
        await expectLater(
          dioFor(server).get<dynamic>('/'),
          throwsA(isA<DioException>()),
        );
        expect(server.requests, hasLength(1));
      }
    });
  });

  test('any 2xx counts as success', () async {
    // The docs give one code for this call. Both must work.
    for (final status in [200, 201]) {
      final server = FakeServer([FakeServer.json(status, <Object?>[])]);
      expect(await AgriSyncApi(dioFor(server)).orders.getOrders(), isEmpty);
    }
  });

  group('generated models', () {
    test('a status we do not know yet is kept, not an error', () {
      final status = SellerOrderStatus.fromJson('PAUSED');
      expect(status, isA<SellerOrderStatusUnknown>());
      expect(SellerOrderStatus.fromJson('READY'), SellerOrderStatus.ready);
    });

    test('an update sends only what changed', () {
      expect(
        const UpdateOrderRequest(status: SellerOrderStatus.ready).toJson(),
        {'status': 'READY'},
      );
    });

    test('an update can clear a field', () {
      expect(const UpdateOrderRequest(notes: (value: null)).toJson(), {
        'notes': null,
      });
    });
  });
}
