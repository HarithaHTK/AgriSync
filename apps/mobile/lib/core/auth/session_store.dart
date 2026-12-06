import 'dart:convert';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The saved sign-in: the token, and the last user the server told us about.
///
/// The user is kept so that opening the app without a connection still shows
/// the right screens for the person's role.
class SessionStore {
  SessionStore(this._storage);

  static const _tokenKey = 'session_token';
  static const _userKey = 'session_user';

  final KeyValueStorage _storage;

  // The API client asks for the token on every request, and the keystore is
  // slow, so it is read once.
  String? _token;
  var _tokenLoaded = false;

  Future<String?> token() async {
    if (!_tokenLoaded) {
      _token = await _storage.read(_tokenKey);
      _tokenLoaded = true;
    }
    return _token;
  }

  /// The saved user, or null if there is none or it can't be read.
  Future<User?> user() async {
    final saved = await _storage.read(_userKey);
    if (saved == null) return null;
    try {
      return User.fromJson(jsonDecode(saved) as Map<String, Object?>);
    } on Object {
      return null;
    }
  }

  Future<void> save({required String token, required User user}) async {
    _token = token;
    _tokenLoaded = true;
    await _storage.write(_tokenKey, token);
    await saveUser(user);
  }

  Future<void> saveUser(User user) =>
      _storage.write(_userKey, jsonEncode(user.toJson()));

  Future<void> clear() async {
    _token = null;
    _tokenLoaded = true;
    await _storage.delete(_tokenKey);
    await _storage.delete(_userKey);
  }

  /// Clears the session only if [token] is still the saved one. A late 401 for
  /// an old token must not end a newer sign-in.
  Future<bool> clearIfToken(String token) async {
    if (await this.token() != token) return false;
    await clear();
    return true;
  }
}

final sessionStoreProvider = Provider<SessionStore>(
  (ref) => SessionStore(ref.watch(keyValueStorageProvider)),
);
