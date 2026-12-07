import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final offersRepositoryProvider = Provider<OffersRepository>(
  (ref) => OffersRepository(ref.watch(apiProvider)),
);

class OffersRepository {
  OffersRepository(this._api);

  final AgriSyncApi _api;

  Future<List<ProduceOffer>> mine() =>
      apiCall(_api.produceOffers.getOffersMine);

  /// Saves an offer, off the market until it is updated to open.
  Future<ProduceOffer> create(CreateProduceOfferRequest request) =>
      apiCall(() => _api.produceOffers.postOffers(body: request));

  Future<void> update(String id, UpdateProduceOfferRequest request) =>
      apiCall(() => _api.produceOffers.patchOffersById(id: id, body: request));
}
