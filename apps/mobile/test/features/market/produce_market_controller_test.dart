import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/demands/data/demands_repository.dart';
import 'package:agrisync/features/market/application/produce_market_controller.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/demand_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/offer_fakes.dart';
import '../../helpers/order_fakes.dart';

const _request = SendOfferRequestRequest(
  offerId: 'offer-1',
  quantity: 30,
  date: '2030-03-04',
);

const ({String product, String unit}) _tomatoes = (
  product: 'Tomatoes',
  unit: 'kg',
);

void main() {
  late MockMarketRepository market;
  late MockOrdersRepository orders;
  late MockRequestsRepository requests;
  late MockDemandsRepository demands;
  late ProviderContainer container;
  var role = Role.seller;

  setUpAll(() => registerFallbackValue(_request));

  setUp(() {
    market = MockMarketRepository();
    orders = MockOrdersRepository();
    requests = MockRequestsRepository();
    demands = MockDemandsRepository();
    role = Role.seller;
    when(market.openOffers).thenAnswer(
      (_) async => [testOffer(), testOffer(id: 'old', expired: true)],
    );
    when(orders.list).thenAnswer((_) async => []);
    when(requests.offerRequests).thenAnswer((_) async => [testOfferRequest()]);
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        marketRepositoryProvider.overrideWithValue(market),
        ordersRepositoryProvider.overrideWithValue(orders),
        requestsRepositoryProvider.overrideWithValue(requests),
        demandsRepositoryProvider.overrideWithValue(demands),
      ],
    );
    addTearDown(container.dispose);
  });

  /// Keeps the lists alive, as the screens do.
  Future<void> watchLists() async {
    container
      ..listen(marketOffersProvider, (_, _) {})
      ..listen(pendingOfferRequestsProvider, (_, _) {})
      ..listen(requestTargetsProvider(_tomatoes), (_, _) {})
      ..listen(requestProduceControllerProvider, (_, _) {});
    await pumpEventQueue();
  }

  Future<bool> send() =>
      container.read(requestProduceControllerProvider.notifier).send(_request);

  test('leaves out offers whose last day has passed', () async {
    await watchLists();
    expect(container.read(marketOffersProvider).value!.map((o) => o.id), [
      'offer-1',
    ]);
  });

  test('offers only orders that can take it, same product first', () async {
    when(orders.list).thenAnswer(
      (_) async => [
        testOrder(id: 'leeks', product: 'Leeks', date: '2030-03-01'),
        testOrder(id: 'later', date: '2030-03-20'),
        testOrder(id: 'sooner'),
        testOrder(id: 'delivered', status: 'DELIVERED'),
        testOrder(id: 'covered', assigned: 80),
        testOrder(id: 'unwanted', supplyStatus: 'CANCELLED'),
      ],
    );
    await watchLists();
    expect(
      container
          .read(requestTargetsProvider(_tomatoes))
          .value!
          .map((t) => t.key),
      ['sooner', 'later', 'leeks', 'stock'],
    );
  });

  test(
    'a buyer gets the demands and portions that still lack supply',
    () async {
      role = Role.buyer;
      when(demands.list).thenAnswer(
        (_) async => [
          testDemand(id: 'leeks', product: 'Leeks'),
          testDemand(id: 'full', committed: 100),
          testDemand(id: 'past', start: '2020-01-06', end: '2020-01-12'),
          testDemand(id: 'bags', unit: 'bags'),
          testDemand(
            id: 'parts',
            portions: [
              testPortion('done', '2030-03-05', committed: 50),
              testPortion('open', '2030-03-08'),
            ],
          ),
        ],
      );
      await container.read(sessionProvider.future);
      await watchLists();
      expect(
        container
            .read(requestTargetsProvider(_tomatoes))
            .value!
            .map((t) => t.key),
        ['open', 'leeks'],
      );
      verifyNever(orders.list);
    },
  );

  test('a sent request refetches the offers, orders and requests', () async {
    when(() => market.requestProduce(any())).thenAnswer((_) async {});
    await watchLists();
    clearInteractions(market);
    clearInteractions(orders);
    clearInteractions(requests);

    expect(await send(), isTrue);
    await pumpEventQueue();
    verify(market.openOffers).called(1);
    verify(orders.list).called(1);
    verify(requests.offerRequests).called(1);
  });

  test('a refused request keeps the reason and refetches too', () async {
    when(() => market.requestProduce(any())).thenThrow(
      const AppFailure(FailureKind.conflict, serverMessages: ['Already sent.']),
    );
    await watchLists();
    clearInteractions(market);

    expect(await send(), isFalse);
    await pumpEventQueue();
    expect(
      container.read(requestProduceControllerProvider).failure?.serverMessages,
      ['Already sent.'],
    );
    verify(market.openOffers).called(1);
  });

  test('a second tap while sending does nothing', () async {
    when(() => market.requestProduce(any())).thenAnswer((_) async {});
    await watchLists();

    final first = send();
    expect(await send(), isFalse);
    await first;
    verify(() => market.requestProduce(any())).called(1);
  });
}
