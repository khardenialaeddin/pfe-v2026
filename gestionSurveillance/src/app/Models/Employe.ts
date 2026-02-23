import { User } from './User';

export class Employe {
 id: number;
  nom: string;
  matricule: string;
  poste: string;
  departement: string;
  localisation: string;
  user: User | null;
  statut: string ;


    constructor(id: number,
        nom: string,
        matricule: string,
        poste: string,
        departement: string,
        localisation: string,
        user: User | null , statut: string) {
        this.id = id;
        this.nom = nom;
        this.matricule = matricule;
        this.poste = poste;
        this.departement = departement;
        this.localisation = localisation;
        this.user = user;
        this.statut = statut;
    }

    equals(other: Employe): boolean {
        if (!(other instanceof Employe)) {
            return false;
        }
        return this.id === other.id;
    }


}