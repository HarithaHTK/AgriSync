// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get appName => 'AgriSync';

  @override
  String get tryAgain => 'Try again';

  @override
  String get notNow => 'Not now';

  @override
  String get loading => 'Loading';

  @override
  String get chooseDate => 'Choose a date';

  @override
  String optionalField({required String label}) {
    return '$label (optional)';
  }

  @override
  String money({required String amount}) {
    return 'Rs. $amount';
  }

  @override
  String quantityWithUnit({required String quantity, required String unit}) {
    return '$quantity $unit';
  }

  @override
  String pricePerUnit({required String price, required String unit}) {
    return '$price per $unit';
  }

  @override
  String get failureConnection =>
      'Can\'t reach the server. Check your connection and try again.';

  @override
  String get failureInvalid => 'Check what you entered and try again.';

  @override
  String get failureSignedOut => 'Sign in to continue.';

  @override
  String get failureNotAllowed => 'You don\'t have access to this.';

  @override
  String get failureNotFound => 'This is no longer available.';

  @override
  String get failureConflict => 'This has changed. Check it and try again.';

  @override
  String get failureServer => 'Something went wrong. Try again.';

  @override
  String get close => 'Close';

  @override
  String get signInTitle => 'Sign in to AgriSync';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Password';

  @override
  String get signInAction => 'Continue';

  @override
  String get showPassword => 'Show password';

  @override
  String get hidePassword => 'Hide password';

  @override
  String get forgotPassword => 'Forgot password?';

  @override
  String get forgotPasswordTitle => 'Forgot your password?';

  @override
  String get forgotPasswordBody =>
      'An AgriSync admin can reset it for you. Ask them, then sign in with the new password.';

  @override
  String get signOut => 'Sign out';

  @override
  String signedInAs({required String name}) {
    return 'Signed in as $name';
  }

  @override
  String get brandTagline => 'From farm to buyer, in sync';

  @override
  String brandDescription({required String audience}) {
    return 'A demand-driven agricultural supply chain platform connecting $audience in one place.';
  }

  @override
  String get brandAudience => 'growers and buyers';

  @override
  String get emailHint => 'Your email';

  @override
  String get passwordHint => 'Your password';
}
