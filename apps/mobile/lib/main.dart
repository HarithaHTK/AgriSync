import 'package:agrisync/app/app.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

void main() {
  // Riverpod would retry a failed load up to ten times. The API client already
  // repeats what is worth repeating; after that, the user decides.
  runApp(
    ProviderScope(retry: (count, error) => null, child: const AgriSyncApp()),
  );
}
