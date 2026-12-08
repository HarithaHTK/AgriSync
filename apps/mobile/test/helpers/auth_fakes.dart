import 'dart:convert';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:mocktail/mocktail.dart';

class MemoryStorage implements KeyValueStorage {
  MemoryStorage([Map<String, String>? initial]) : values = {...?initial};

  /// Storage as it is after a sign-in.
  MemoryStorage.signedIn({String token = 'tok-1', bool withUser = true})
    : values = {
        'session_token': token,
        if (withUser) 'session_user': jsonEncode(testUser().toJson()),
      };

  final Map<String, String> values;

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String value) async => values[key] = value;

  @override
  Future<void> delete(String key) async => values.remove(key);
}

class MockAuthRepository extends Mock implements AuthRepository {}

User testUser({
  Role role = Role.supplier,
  String firstName = 'Jane',
  String email = 'jane@example.com',
}) => User(
  id: '6f1c0c7e-0000-4000-8000-000000000001',
  email: email,
  firstName: firstName,
  lastName: 'Farmer',
  role: role,
  aiBriefs: true,
  aiLanguage: AiLanguage.en,
  createdAt: DateTime.utc(2026, 12, 1),
);

AuthResponse testSignIn({String token = 'tok-1'}) => AuthResponse(
  user: testUser(),
  redirectTo: '/supplier',
  token: token,
  expiresAt: DateTime.utc(2027, 1, 1),
);
