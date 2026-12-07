import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/offers/application/offers_controller.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:agrisync/features/produce_plans/application/produce_plans_controller.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/offer_fakes.dart';
import '../../helpers/produce_fakes.dart';

const _create = CreateProduceOfferRequest(
  product: 'Tomatoes',
  unit: CreateProduceOfferRequestUnit.kg,
  quantity: 300,
  unitPrice: 90,
  availableFrom: '2030-03-04',
);
const _close = UpdateProduceOfferRequest(status: MarketOfferStatus.closed);
const _refused = AppFailure(
  FailureKind.invalid,
  serverMessages: ['Offer at most 200 kg here.'],
);

void main() {
  late MockOffersRepository offers;
  late MockProducePlansRepository produce;
  late ProviderContainer container;

  setUpAll(() {
    registerFallbackValue(_create);
    registerFallbackValue(_close);
  });

  setUp(() async {
    offers = MockOffersRepository();
    produce = MockProducePlansRepository();
    when(offers.mine).thenAnswer((_) async => [testOffer()]);
    when(() => offers.create(any())).thenAnswer((_) async => testOffer());
    when(() => offers.update(any(), any())).thenAnswer((_) async {});
    when(produce.list).thenAnswer((_) async => [testPlan()]);
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        offersRepositoryProvider.overrideWithValue(offers),
        producePlansRepositoryProvider.overrideWithValue(produce),
      ],
    );
    addTearDown(container.dispose);
    container
      ..listen(myOffersProvider, (_, _) {})
      ..listen(producePlansProvider, (_, _) {})
      ..listen(offerUpdateControllerProvider, (_, _) {})
      ..listen(sellControllerProvider, (_, _) {});
    await pumpEventQueue();
    clearInteractions(offers);
    clearInteractions(produce);
  });

  Future<void> expectRefetched() async {
    await pumpEventQueue();
    verify(offers.mine).called(1);
    verify(produce.list).called(1);
  }

  Future<bool> save() => container
      .read(offerUpdateControllerProvider.notifier)
      .save('offer-1', _close);

  Future<SellOutcome> sell() => container
      .read(sellControllerProvider.notifier)
      .sell(_create, const [MarketRole.buyer]);

  test('a saved change refetches offers and crops', () async {
    expect(await save(), isTrue);
    await expectRefetched();
  });

  test('a refused change keeps the reason, and refetches', () async {
    when(() => offers.update(any(), any())).thenThrow(_refused);

    expect(await save(), isFalse);
    expect(
      container.read(offerUpdateControllerProvider).failure,
      same(_refused),
    );
    await expectRefetched();
  });

  test('selling saves the offer, then puts it on the market', () async {
    expect(await sell(), isA<SellListed>());

    verify(() => offers.create(_create)).called(1);
    final update =
        verify(() => offers.update('offer-1', captureAny())).captured.single
            as UpdateProduceOfferRequest;
    expect(update.toJson(), {
      'status': 'OPEN',
      'visibleTo': ['BUYER'],
    });
    await expectRefetched();
  });

  test('a refused offer goes no further', () async {
    when(() => offers.create(any())).thenThrow(_refused);

    expect(await sell(), isA<SellNotSaved>());
    expect(container.read(sellControllerProvider).failure, same(_refused));
    verifyNever(() => offers.update(any(), any()));
    await expectRefetched();
  });

  test('an offer saved but not listed is told apart', () async {
    when(() => offers.update(any(), any()))
        .thenThrow(const AppFailure(FailureKind.connection));

    final outcome = await sell();
    expect(outcome, isA<SellSavedOffMarket>());
    expect((outcome as SellSavedOffMarket).offerId, 'offer-1');
    await expectRefetched();
  });
}
