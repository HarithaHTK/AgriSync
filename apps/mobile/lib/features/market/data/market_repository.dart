import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final marketRepositoryProvider = Provider<MarketRepository>(
  (ref) => MarketRepository(ref.watch(apiProvider)),
);

class MarketRepository {
  MarketRepository(this._api);

  final AgriSyncApi _api;

  /// What others need supplied, as the server orders it.
  Future<List<FeedPost>> openNeeds() =>
      apiCall(() => _api.feed.getFeed(status: FeedPostStatus.open));

  Future<void> send(SendSupplyRequestRequest request) =>
      apiCall(() => _api.supplyRequests.postSupplyRequests(body: request));

  /// What others have for sale, as the server orders it.
  Future<List<ProduceOffer>> openOffers() => apiCall(
    () => _api.produceOffers.getOffers(status: MarketOfferStatus.open),
  );

  /// Every product's demand against what's for sale and coming.
  Future<MarketInsights> insights() =>
      apiCall(() => _api.market.getMarketInsights());

  Future<void> requestProduce(SendOfferRequestRequest request) =>
      apiCall(() => _api.produceOffers.postOfferRequests(body: request));
}
