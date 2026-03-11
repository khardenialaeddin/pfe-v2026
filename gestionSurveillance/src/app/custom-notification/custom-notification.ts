import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-custom-notification',
  imports: [CommonModule],
  templateUrl: './custom-notification.html',
  styleUrl: './custom-notification.css',
})
export class CustomNotification {

  visible = false;
  title = '';
  message = '';

  show(title: string, message: string) {
    this.title = title;
    this.message = message;
    this.visible = true;
    setTimeout(() => this.close(), 5000);
  }

  close() { this.visible = false; }

}
