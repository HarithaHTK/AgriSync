import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final profileRepositoryProvider = Provider<ProfileRepository>(
  (ref) => ProfileRepository(ref.watch(apiProvider)),
);

class ProfileRepository {
  ProfileRepository(this._api);

  final AgriSyncApi _api;

  /// Only the fields that are set are sent.
  Future<User> update(UpdateProfileRequest changes) =>
      apiCall(() => _api.auth.patchAuthMe(body: changes));

  Future<void> changePassword(ChangePasswordRequest request) =>
      apiCall(() => _api.auth.postAuthMePassword(body: request));
}
