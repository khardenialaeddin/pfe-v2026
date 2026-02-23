export class User {
  id: number;
  username: string;
  email: string;
  provider?: string;
  confirmed?: boolean;
  blocked?: boolean;
  role?: any; 
  createdAt?: Date;
  updatedAt?: Date;


    constructor(id: number,
        username: string,
        email: string,
        provider?: string,
        confirmed?: boolean,
        blocked?: boolean,
        role?: any,
        createdAt?: Date,
        updatedAt?: Date) {
        this.id = id;
        this.username = username;
        this.email = email;
        this.provider = provider;
        this.confirmed = confirmed;
        this.blocked = blocked;
        this.role = role;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    equals(other: User): boolean {
        if (!(other instanceof User)) {
            return false;
        }
        return this.id === other.id;
    }


}